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
const append = z.object({ ...base, project: z.unknown() }).strict();
const restore = z.object({ ...base, from: natural.positive() }).strict();
const windowMs = 30 * 86_400_000;
const label = z.string().max(80).regex(/^[^\u0000-\u001f\u007f]*$/);
const rename = z.object({
  revision: natural.positive(), base: natural.positive(), label, previous: label,
}).strict();
const summary = z.object({
  revision: natural.positive(), updated: natural, restoredFrom: natural.positive().optional(),
});
const row = summary.extend({ title: z.string(), name: label.min(1).optional() });
export const scoreItem = row.extend({ id: identifier });
const deleted = z.object({
  trashId: identifier, deletedAt: natural, expiresAt: natural,
  purge: z.object({ token: identifier, until: natural }).optional(),
});
export const storedScore = scoreItem.extend({
  trash: deleted.optional(), reviewAt: natural.optional(), card: cardSchema.optional(),
});
const operation = summary.extend({ digest: z.string() });
const chunkBytes = 768 * 1024;
const maxChunks = Math.ceil((8 * 1024 * 1024) / chunkBytes);
const version = row.extend({ chunks: natural.positive().max(maxChunks), operationId: identifier.optional() });
type Revision = z.infer<typeof version>;

function retained(meta: Revision, current: number, now: number) {
  return meta.revision <= current && (meta.revision === current || !!meta.name || meta.updated + windowMs > now);
}

function badRequest(): never {
  throw new ApiError(400, "Confira o projeto e os dados desta alteração.");
}
export function missing(): never {
  throw new ApiError(404, "Partitura ou revisão indisponível.");
}
function corrupt(): never {
  throw new ApiError(500, "Revisão indisponível. Tente abrir uma anterior.");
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
    const rows = (await this.db.list(path + "/revisions")).map(doc => version.parse(doc));
    const head = await visible(this.db, uid, id);
    if (!rows.length) missing();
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
      if (!raw) return;
      const current = version.parse(raw);
      if (current.revision !== selected.revision || current.updated !== selected.updated ||
          current.revision >= head.revision || retained(current, head.revision, this.now())) return;
      if (key && identifier.safeParse(key).success) {
        const receiptPath = target + "/operations/o_" + key;
        const receipt = await tx.read(receiptPath);
        if (receipt && operation.parse(receipt).revision === current.revision) tx.remove(receiptPath);
      }
      for (let n = 0; n < current.chunks; n++) tx.remove(path + "/solanoChunks/" + n);
      tx.remove(path);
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
    const repo = path + "/revisions/" + revision;
    const data = await this.db.read(repo);
    if (!data) missing();
    const meta = version.parse(data);
    if (!retained(meta, head.revision, this.now())) missing();
    const parts = await Promise.all(
      Array.from({ length: meta.chunks }, (_, index) => this.db.read(repo + "/solanoChunks/" + index)),
    );
    const buffers = parts.map((value) => {
      const bytes = (value as { bytes?: unknown } | undefined)?.bytes;
      if (!(bytes instanceof Uint8Array) || bytes.length > chunkBytes) corrupt();
      return bytes;
    });
    const result = await readProject(Buffer.concat(buffers)).catch(corrupt);
    if (result.status !== "ok" || result.project.score.id !== id || meta.revision !== revision) corrupt();
    const current = await visible(this.db, uid, id);
    const latest = await this.db.read(repo);
    if (!latest || !retained(version.parse(latest), current.revision, this.now())) missing();
    return { project: result.project, revision, updated: meta.updated };
  }

  async save(uid: string, id: string, input: unknown, isRestore = false) {
    const path = pathOf(uid, id);
    const body = (isRestore ? restore : append).safeParse(input);
    if (!body.success) badRequest();
    const request = body.data;
    const { base, operationId } = request;
    let project: Project;
    if ("from" in request) {
      project = (await this.load(uid, id, request.from)).project;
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
    const digest = createHash("sha256")
      .update(JSON.stringify([base, "from" in request ? request.from : project]))
      .digest("hex");
    const payload = await writeProject(project).catch((error) => {
      if (error instanceof Error && /ultrapassa (8|16) MiB/.test(error.message))
        throw new ApiError(413, error.message);
      throw error;
    });
    const op = path + "/operations/o_" + operationId;
    const chunks = Math.ceil(payload.length / chunkBytes);
    return this.db.atomic(async (tx) => {
      await assertOpen(tx, uid);
      const head = await tx.read(path);
      // Uma gravação iniciada antes do encerramento pode terminar depois de
      // apagado o marcador. Nunca recriar obras de uma identidade removida.
      if (!head && this.db.identity && !(await this.db.identity.active(uid)))
        throw new ApiError(401, "Sessão encerrada.");
      const stored = head ? storedScore.parse(head) : undefined;
      if (stored?.trash) missing();
      // Uma confirmação perdida continua idempotente mesmo com a base já avançada.
      const previous = await tx.read(op);
      if (previous) {
        const receipt = operation.parse(previous);
        if (receipt.digest !== digest) throw new ApiError(409, "Operação já usada em outra alteração.");
        return summary.parse(receipt);
      }
      if ((head ? summary.parse(head).revision : 0) !== base)
        throw new ApiError(409, "A versão da conta mudou. Compare antes de salvar.");
      if ("from" in request) {
        const source = await tx.read(path + "/revisions/" + request.from);
        if (!source || !retained(version.parse(source), base, this.now())) missing();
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
      tx.write(repo, { ...record, chunks, operationId });
      for (let i = 0; i < chunks; i++) {
        tx.write(repo + "/solanoChunks/" + i, {
          bytes: Buffer.from(payload.subarray(i * chunkBytes, (i + 1) * chunkBytes)),
        });
      }
      return receipt;
    });
  }
}
