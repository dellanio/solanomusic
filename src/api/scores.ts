import { createHash } from "node:crypto";
import { z } from "zod";
import { parseProject, readProject, writeProject, type Project } from "../core/archive";
import { identifier } from "../core/model";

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
const summary = z.object({ revision: natural.positive(), updated: natural });
const row = summary.extend({ title: z.string() });
export const scoreItem = row.extend({ id: identifier });
const deleted = z.object({
  trashId: identifier, deletedAt: natural, expiresAt: natural,
  purge: z.object({ token: identifier, until: natural }).optional(),
});
export const storedScore = scoreItem.extend({ trash: deleted.optional() });
const operation = summary.extend({ digest: z.string() });
const chunkBytes = 768 * 1024;
const maxChunks = Math.ceil((8 * 1024 * 1024) / chunkBytes);
const version = row.extend({ chunks: natural.positive().max(maxChunks) });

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

const newest = (a: { revision: number }, b: { revision: number }) => b.revision - a.revision;

export class Scores {
  constructor(readonly db: Documents) {}

  async entries(uid: string) {
    return (await this.db.list(shelf(uid))).map(doc => storedScore.parse(doc));
  }

  async list(uid: string) {
    return (await this.entries(uid)).filter(item => !item.trash)
      .map(item => scoreItem.parse(item))
      .sort((a, b) => b.updated - a.updated);
  }

  async history(uid: string, id: string) {
    await visible(this.db, uid, id);
    const rows = await this.db.list(pathOf(uid, id) + "/revisions");
    await visible(this.db, uid, id);
    if (!rows.length) missing();
    return rows.map((doc) => row.parse(doc)).sort(newest);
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
    await visible(this.db, uid, id);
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
      if (head && storedScore.parse(head).trash) missing();
      // Uma confirmação perdida continua idempotente mesmo com a base já avançada.
      const previous = await tx.read(op);
      if (previous) {
        const receipt = operation.parse(previous);
        if (receipt.digest !== digest) throw new ApiError(409, "Operação já usada em outra alteração.");
        return summary.parse(receipt);
      }
      if ((head ? summary.parse(head).revision : 0) !== base)
        throw new ApiError(409, "A versão da conta mudou. Compare antes de salvar.");
      const receipt = { revision: base + 1, updated: Date.now() };
      const record = { ...receipt, title: project.score.title };
      const repo = path + "/revisions/" + receipt.revision;
      tx.write(path, { ...record, id });
      tx.write(op, { ...receipt, digest });
      tx.write(repo, { ...record, chunks });
      for (let i = 0; i < chunks; i++) {
        tx.write(repo + "/solanoChunks/" + i, {
          bytes: Buffer.from(payload.subarray(i * chunkBytes, (i + 1) * chunkBytes)),
        });
      }
      return receipt;
    });
  }
}
