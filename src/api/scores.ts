import { createHash } from "node:crypto";
import { z } from "zod";
import { parseProject, readProject, writeProject, type Project } from "../core/archive";
import { identifier } from "../core/model";
import { cardFor, cardSchema, changePlacement, organize } from "../core/library";

type DocumentData = Record<string, unknown>;
export type Transaction = {
  read(path: string): Promise<unknown>;
  write(path: string, data: DocumentData): void;
  remove?(path: string): void;
};
export interface Documents {
  read(path: string): Promise<unknown>;
  list(path: string): Promise<unknown[]>;
  eraseCollection?(path: string): Promise<void>;
  findOperation?(path: string, revision: number): Promise<string | undefined>;
  identity?: { active(uid: string): Promise<boolean>; remove(uid: string): Promise<void> };
  atomic<T>(work: (tx: Transaction) => Promise<T>): Promise<T>;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const natural = z.number().int().nonnegative().safe();
const base = { base: natural, operationId: identifier };
const append = z.object({ ...base, project: z.unknown(), origin: z.literal("drive").optional() }).strict();
const restore = z.object({ ...base, from: natural.positive() }).strict();
const windowMs = 30 * 86_400_000;
const label = z.string().max(80).regex(/^[^\u0000-\u001f\u007f]*$/);
const rename = z.object({
  revision: natural.positive(), base: natural.positive(), label, previous: label,
}).strict();
const summary = z.object({
  revision: natural.positive(), updated: natural, restoredFrom: natural.positive().optional(),
});
const row = summary.extend({
  title: z.string(), name: label.min(1).optional(),
  checkpoint: z.enum(["structure", "restore", "drive", "import"]).optional(),
});
export const scoreItem = row.extend({ id: identifier });
const deleted = z.object({
  trashId: identifier, deletedAt: natural, expiresAt: natural,
  purge: z.object({ token: identifier, until: natural }).optional(),
});
export const storedScore = scoreItem.extend({
  trash: deleted.optional(), reviewAt: natural.optional(), card: cardSchema.optional(),
});
const operation = summary.extend({ digest: z.string() });
export const chunkBytes = 768 * 1024;
const maxChunks = Math.ceil((8 * 1024 * 1024) / chunkBytes);
const sha256 = z.string().regex(/^[a-f0-9]{64}$/);
const version = row.extend({
  chunks: natural.positive().max(maxChunks), operationId: identifier.optional(),
  archiveSha256: sha256.optional(), structureHash: sha256.optional(),
});

// Uma alteração de notas ou de título não cria um marco estrutural.
// Incluir a ordem das pautas, dos compassos e dos exercícios.
export function revisionStructureHash(project: Project) {
  const parts = project.score.parts.map(part => [part.id, part.instrumentId,
    [part, ...(part.staves ?? [])].map(staff => [staff.id,
      staff.measures.map(bar => [bar.id, bar.meter, bar.groups, bar.pickup])])]);
  return createHash("sha256").update(JSON.stringify([parts, project.layouts.breaks])).digest("hex");
}
type Revision = z.infer<typeof version>;

function operationDigest(base: number, value: unknown, external = false) {
  return createHash("sha256")
    .update(JSON.stringify(external ? [base, "drive", value] : [base, value]))
    .digest("hex");
}

// As primeiras restaurações não indicavam a origem no índice nem no recibo.
// Sem vínculo explícito, só r1 é inequivocamente uma gravação de conteúdo.
async function legacyVerifier(db: Documents, path: string, meta: Revision) {
  const { revision, updated, restoredFrom } = meta;
  const operations = path + "/operations";
  const id = meta.operationId ?? (revision === 1 ? await db.findOperation?.(operations, revision) : undefined);
  if (id === undefined) return;
  const damaged = () => new DamagedRevision(revision);
  if (!identifier.safeParse(id).success) throw damaged();
  const parsed = operation.safeParse(await db.read(operations + "/o_" + id));
  if (!parsed.success || parsed.data.revision !== revision || parsed.data.updated !== updated ||
      parsed.data.restoredFrom !== restoredFrom) throw damaged();
  const { digest } = parsed.data;
  const base = revision - 1;
  if (restoredFrom !== undefined) {
    // O recibo comprova a intenção de restaurar, sem vincular os bytes.
    // A origem pode já ter saído da janela de retenção.
    if (restoredFrom > base || operationDigest(base, restoredFrom) !== digest) throw damaged();
    return;
  }
  return (source: unknown) => operationDigest(base, source) === digest ||
    (base > 0 && operationDigest(base, source, true) === digest);
}

// Obras e entregas usam o mesmo particionamento. Conferir também os limites
// de cada bloco, pois um bloco vazio não altera o resumo da concatenação.
export function assembleBlocks(parts: readonly unknown[]) {
  if (!parts.length || parts.length > maxChunks) return;
  const chunks: Uint8Array[] = [];
  for (const [index, part] of parts.entries()) {
    const bytes = (part as { bytes?: unknown } | undefined)?.bytes;
    if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length > chunkBytes ||
        (index < parts.length - 1 && bytes.length !== chunkBytes)) return;
    chunks.push(bytes);
  }
  const size = (parts.length - 1) * chunkBytes + chunks.at(-1)!.length;
  if (size <= 8 * 1024 * 1024) return Buffer.concat(chunks);
}

function retained(meta: Revision, current: number, now: number) {
  return meta.revision <= current && (meta.revision === current || !!meta.name || meta.updated + windowMs > now);
}

function badRequest(): never {
  throw new ApiError(400, "Confira o projeto e os dados desta alteração.");
}
export function missing(): never {
  throw new ApiError(404, "Partitura ou revisão indisponível.");
}
export class DamagedRevision extends ApiError {
  constructor(readonly revision: number) {
    super(500, "Revisão danificada. Confira as versões anteriores.");
  }
}

// O caminho sempre começa pelo usuário autenticado. Os prefixos também evitam
// IDs reservados no Firestore, inclusive em arquivos importados de outro editor.
export function userPath(uid: string) {
  return "solanoUsers/u_" + Buffer.from(uid).toString("base64url");
}
function shelf(uid: string) {
  return userPath(uid) + "/scores";
}
export function pathOf(uid: string, id: string) {
  if (!identifier.safeParse(id).success) badRequest();
  return shelf(uid) + "/s_" + id;
}
export async function assertOpen(reader: Pick<Documents, "read">, uid: string) {
  const value = await reader.read(userPath(uid));
  if (value && typeof value === "object" && "closing" in value && value.closing === true)
    throw new ApiError(423, "Encerramento iniciado. Confirme novamente para concluir a remoção.");
}

// Mesmo uma leitura por número de revisão depende da situação atual da obra.
export async function visible(reader: Pick<Documents, "read">, uid: string, id: string) {
  await assertOpen(reader, uid);
  const raw = await reader.read(pathOf(uid, id));
  if (!raw) missing();
  const current = storedScore.parse(raw);
  if (current.trash || current.id !== id) missing();
  return current;
}

// Autorizar entregas sem reabrir o arquivo inteiro a cada consulta.
// Aplicar a mesma janela de retenção de load e nomeação.
export async function authorizeRevision(reader: Pick<Documents, "read">, uid: string,
  id: string, revision: number, now: number) {
  const current = await visible(reader, uid, id);
  const raw = await reader.read(pathOf(uid, id) + "/revisions/" + revision);
  if (!raw) missing();
  const meta = version.parse(raw);
  if (meta.revision !== revision || !retained(meta, current.revision, now)) missing();
}

// O destino precisa continuar disponível e corresponder ao recibo da conta.
// Na restauração, a origem pode ter expirado após a primeira tentativa.
async function confirmedWrite(tx: Transaction, path: string, current: number, now: number,
  request: z.infer<typeof restore> | z.infer<typeof append>, digest: string, raw: unknown) {
  const { base, operationId } = request;
  const from = "from" in request ? request.from : undefined;
  const revision = base + 1;
  const parsed = operation.safeParse(raw);
  if (!parsed.success) throw new DamagedRevision(revision);
  const receipt = parsed.data;
  if (receipt.digest !== digest)
    throw new ApiError(409, "Operação já usada em outra alteração.");
  if (receipt.revision !== revision || revision > current || (from !== undefined && from > base) ||
      (receipt.restoredFrom !== undefined && receipt.restoredFrom !== from))
    throw new DamagedRevision(revision);
  const index = await tx.read(path + "/revisions/" + revision);
  if (!index && revision < current) missing();
  const target = version.safeParse(index);
  if (!target.success || target.data.revision !== revision || target.data.updated !== receipt.updated ||
      target.data.restoredFrom !== receipt.restoredFrom ||
      (target.data.operationId !== undefined && target.data.operationId !== operationId))
    throw new DamagedRevision(revision);
  if (!retained(target.data, current, now)) missing();
  return summary.parse(receipt);
}

const newest = (a: { revision: number }, b: { revision: number }) => b.revision - a.revision;

export class Scores {
  constructor(readonly db: Documents, private readonly now: () => number = Date.now) {}

  async entries(uid: string) {
    return (await this.db.list(shelf(uid))).map(doc => storedScore.parse(doc));
  }

  async list(uid: string) {
    return (await this.entries(uid)).filter(item => !item.trash)
      .map(item => scoreItem.parse(item))
      .sort((a, b) => b.updated - a.updated);
  }

  // Gerar a ficha de obras anteriores apenas na primeira consulta. A revisão
  // é conferida novamente antes de registrar a projeção.
  async index(uid: string, item: z.infer<typeof storedScore>) {
    if (item.card) return { ...scoreItem.parse(item), card: item.card };
    const { project } = await this.load(uid, item.id, item.revision);
    const card = cardFor(project);
    return this.db.atomic(async tx => {
      const current = await visible(tx, uid, item.id);
      if (current.card) return { ...scoreItem.parse(current), card: current.card };
      if (current.revision !== item.revision) throw new ApiError(409, "Atualize a biblioteca.");
      tx.write(pathOf(uid, item.id), { ...current, card });
      return { ...scoreItem.parse(current), card };
    });
  }

  async organize(uid: string, id: string, input: unknown) {
    const parsed = organize.safeParse(input);
    if (!parsed.success) badRequest();
    const { base, version, ...fields } = parsed.data;
    const before = await visible(this.db, uid, id);
    if (!before.card) await this.index(uid, before);
    return this.db.atomic(async tx => {
      const head = await visible(tx, uid, id);
      const card = head.card && changePlacement(head.card, version, fields);
      if (head.revision !== base || !card)
        throw new ApiError(409, "A partitura mudou. Atualize a biblioteca antes de organizar.");
      if (card !== head.card) tx.write(pathOf(uid, id), { ...head, card });
      return { ...scoreItem.parse(head), card };
    });
  }

  async history(uid: string, id: string) {
    await visible(this.db, uid, id);
    const path = pathOf(uid, id);
    // Um índice inválido não autoriza ler nem eliminar os seus blocos.
    // As demais revisões continuam acessíveis para recuperação.
    const rows = (await this.db.list(path + "/revisions")).flatMap(doc => {
      const parsed = version.safeParse(doc);
      return parsed.success ? [parsed.data] : [];
    });
    const head = await visible(this.db, uid, id);
    const now = this.now();
    const expired = rows.filter(r => r.revision < head.revision && !retained(r, head.revision, now));
    for (const old of expired.slice(0, 8)) await this.prune(uid, id, old);
    const keep = rows.filter(r => retained(r, head.revision, now));
    // Um lote por consulta. Quando não há mais vencidas, aguardar a próxima
    // data de vencimento, inclusive se a obra tiver só uma revisão antiga.
    if (this.db.eraseCollection && (head.reviewAt ?? 0) <= now) {
      const deadline = keep.reduce((time, r) => r.name || r.revision === head.revision
        ? time : Math.min(time, r.updated + windowMs), now + windowMs);
      await this.db.atomic(async tx => {
        const current = await visible(tx, uid, id);
        if (current.revision === head.revision && current.reviewAt === head.reviewAt)
          tx.write(path, { ...current, reviewAt: expired.length > 8 ? now : deadline });
      });
    }
    return keep.map(doc => row.parse(doc)).sort(newest);
  }

  private async prune(uid: string, id: string, selected: Revision) {
    const target = pathOf(uid, id);
    const path = target + "/revisions/" + selected.revision;
    // As versões anteriores do servidor não registravam o ID da operação
    // na revisão. Nos dados antigos, localizar o recibo pelo número.
    const key = selected.operationId ?? await this.db.findOperation?.(target + "/operations", selected.revision);
    await this.db.atomic(async tx => {
      if (!tx.remove) return;
      const head = await visible(tx, uid, id);
      const raw = await tx.read(path);
      const parsed = version.safeParse(raw);
      if (!parsed.success) return;
      const current = parsed.data;
      if (current.revision !== selected.revision || current.updated !== selected.updated ||
          current.operationId !== selected.operationId ||
          current.revision >= head.revision || retained(current, head.revision, this.now())) return;
      if (key && identifier.safeParse(key).success) {
        const receiptPath = target + "/operations/o_" + key;
        // Um recibo sem vínculo confiável não impede a remoção dos blocos
        // vencidos nem autoriza excluir uma operação possivelmente distinta.
        const receipt = operation.safeParse(await tx.read(receiptPath));
        if (receipt.success && receipt.data.revision === current.revision &&
            receipt.data.updated === current.updated && receipt.data.restoredFrom === current.restoredFrom)
          tx.remove(receiptPath);
      }
      for (let n = 0; n < current.chunks; n++) tx.remove(path + "/solanoChunks/" + n);
      tx.remove(path);
    });
  }

  async checkpoint(uid: string, id: string, input: unknown) {
    const request = z.object({ base: natural.positive() }).strict().safeParse(input);
    if (!request.success) badRequest();
    const revision = request.data.base;
    const source = pathOf(uid, id) + "/revisions/" + revision;
    return this.db.atomic(async tx => {
      const head = await visible(tx, uid, id);
      if (head.revision !== revision) throw new ApiError(409, "A revisão mudou antes da importação.");
      const original = version.safeParse(await tx.read(source));
      if (!original.success || original.data.revision !== revision) throw new DamagedRevision(revision);
      const marked = { ...original.data, checkpoint: "import" };
      if (original.data.checkpoint !== "import") tx.write(source, marked);
      return row.parse(marked);
    });
  }

  async name(uid: string, id: string, input: unknown) {
    const parsed = rename.safeParse(input);
    if (!parsed.success) badRequest();
    const { revision, base, label, previous } = parsed.data;
    const name = label.trim();
    if (label && !name) badRequest();
    const root = pathOf(uid, id);
    const path = root + "/revisions/" + revision;
    return this.db.atomic(async tx => {
      const head = await visible(tx, uid, id);
      const raw = await tx.read(path);
      if (!raw) missing();
      const current = version.parse(raw);
      if (current.revision !== revision || !retained(current, head.revision, this.now())) missing();
      if (base !== head.revision || ((current.name ?? "") !== previous && (current.name ?? "") !== name))
        throw new ApiError(409, "A revisão mudou. Atualize o histórico antes de nomear.");
      if ((current.name ?? "") === name) return row.parse(current);
      if (name) current.name = name;
      else delete current.name;
      tx.write(path, current);
      if (!name) tx.write(root, { ...head, reviewAt: this.now() });
      return row.parse(current);
    });
  }

  async load(uid: string, id: string, revision?: number) {
    const path = pathOf(uid, id);
    const head = await visible(this.db, uid, id);
    revision ??= head.revision;
    if (!Number.isSafeInteger(revision) || revision <= 0) badRequest();
    if (revision > head.revision) missing();
    const number = revision;
    const corrupt = (): never => { throw new DamagedRevision(number); };
    const repo = path + "/revisions/" + revision;
    const data = await this.db.read(repo);
    if (!data && revision !== head.revision) missing();
    const parsed = version.safeParse(data);
    const meta = parsed.success ? parsed.data : corrupt();
    if (meta.revision !== revision) corrupt();
    if (!retained(meta, head.revision, this.now())) missing();
    const parts = await Promise.all(
      Array.from({ length: meta.chunks }, (_, index) => this.db.read(repo + "/solanoChunks/" + index)),
    );
    const archive = assembleBlocks(parts) ?? corrupt();
    if (meta.archiveSha256 && createHash("sha256").update(archive).digest("hex") !== meta.archiveSha256) corrupt();
    const verify = meta.archiveSha256 ? undefined : await legacyVerifier(this.db, path, meta);
    const result = await readProject(archive, verify).catch(corrupt);
    if (result.status !== "ok" || result.project.score.id !== id || result.project.score.title !== meta.title)
      return corrupt();
    const current = await visible(this.db, uid, id);
    const latest = await this.db.read(repo);
    if (!latest && revision !== current.revision) missing();
    const final = version.safeParse(latest);
    if (!final.success || final.data.revision !== revision || final.data.chunks !== meta.chunks ||
        final.data.updated !== meta.updated || final.data.title !== meta.title ||
        final.data.operationId !== meta.operationId || final.data.restoredFrom !== meta.restoredFrom ||
        final.data.archiveSha256 !== meta.archiveSha256)
      return corrupt();
    if (!retained(final.data, current.revision, this.now())) missing();
    return { project: result.project, revision, updated: meta.updated };
  }

  async save(uid: string, id: string, input: unknown, isRestore = false) {
    const path = pathOf(uid, id);
    const body = (isRestore ? restore : append).safeParse(input);
    if (!body.success) badRequest();
    const request = body.data;
    const { base, operationId } = request;
    const external = "origin" in request && request.origin === "drive";
    if (external && !base) badRequest();
    const op = path + "/operations/o_" + operationId;
    let project: Project;
    if ("from" in request) {
      const lookup = () => this.db.atomic(async tx => {
        const current = await visible(tx, uid, id);
        const previous = await tx.read(op);
        if (previous) return confirmedWrite(tx, path, current.revision, this.now(), request,
          operationDigest(base, request.from), previous);
      });
      const confirmed = await lookup();
      if (confirmed) return confirmed;
      try {
        project = (await this.load(uid, id, request.from)).project;
      } catch (error) {
        // Outra tentativa pode ter terminado antes da remoção da origem.
        if (error instanceof DamagedRevision || (error instanceof ApiError && error.status === 404)) {
          const concurrent = await lookup();
          if (concurrent) return concurrent;
        }
        throw error;
      }
    } else {
      try {
        project = parseProject(request.project);
      } catch {
        badRequest();
      }
    }
    if (project.score.id !== id) badRequest();
    // O arquivo ZIP pode ter horário diferente a cada tentativa. A identidade
    // do pedido usa o JSON já validado e a intenção de salvar ou restaurar.
    const digest = operationDigest(base, "from" in request ? request.from : project, external);
    const payload = await writeProject(project).catch((error) => {
      if (error instanceof Error && /ultrapassa (8|16) MiB/.test(error.message))
        throw new ApiError(413, error.message);
      throw error;
    });
    const archiveSha256 = createHash("sha256").update(payload).digest("hex");
    const structureHash = revisionStructureHash(project);
    const chunks = Math.ceil(payload.length / chunkBytes);
    return this.db.atomic(async (tx) => {
      await assertOpen(tx, uid);
      const head = await tx.read(path);
      // Uma gravação iniciada antes do encerramento pode terminar depois de
      // apagado o marcador. Nunca recriar obras de uma identidade removida.
      if (!head && this.db.identity && !(await this.db.identity.active(uid)))
        throw new ApiError(401, "Sessão encerrada.");
      const stored = head ? storedScore.parse(head) : undefined;
      if (stored?.trash || (stored && stored.id !== id)) missing();
      // Uma confirmação perdida continua idempotente mesmo com a base já avançada.
      const previous = await tx.read(op);
      if (previous) {
        // Outra tentativa pode ter concluído durante a leitura da origem.
        if (!stored) missing();
        return confirmedWrite(tx, path, stored.revision, this.now(), request, digest, previous);
      }
      if ((head ? summary.parse(head).revision : 0) !== base)
        throw new ApiError(409, "A versão da conta mudou. Compare antes de salvar.");
      if ("from" in request) {
        const source = await tx.read(path + "/revisions/" + request.from);
        if (!source || !retained(version.parse(source), base, this.now())) missing();
      }
      // O marco e a revisão nova pertencem à mesma transação. Não
      // regravar um índice inválido ao resgatar uma revisão anterior.
      if (base) {
        const before = path + "/revisions/" + base;
        const previous = version.safeParse(await tx.read(before));
        if (previous.success && previous.data.revision === base) {
          const shape = previous.data.structureHash;
          const changed = shape ? shape !== structureHash :
            stored?.card && stored.card.bars !== project.score.parts[0]!.measures.length;
          const checkpoint = isRestore ? "restore" : external ? "drive" : changed ? "structure" : undefined;
          if (checkpoint) tx.write(before, { ...previous.data, checkpoint });
        }
      }
      const receipt = {
        revision: base + 1, updated: this.now(),
        ...("from" in request ? { restoredFrom: request.from } : {}),
      };
      const record = { ...receipt, title: project.score.title };
      const repo = path + "/revisions/" + receipt.revision;
      const reviewAt = stored
        ? Math.min(stored.reviewAt ?? 0, stored.updated + windowMs)
        : receipt.updated + windowMs;
      tx.write(path, { ...record, id, reviewAt, card: cardFor(project, stored?.card) });
      tx.write(op, { ...receipt, digest });
      tx.write(repo, { ...record, chunks, operationId, archiveSha256, structureHash });
      for (let i = 0; i < chunks; i++) {
        tx.write(repo + "/solanoChunks/" + i, {
          bytes: Buffer.from(payload.subarray(i * chunkBytes, (i + 1) * chunkBytes)),
        });
      }
      return receipt;
    });
  }
}
