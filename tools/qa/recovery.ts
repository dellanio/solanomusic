import { createHash } from "node:crypto";
import { z } from "zod";
import { readProject, type Project } from "../../src/core/archive";
import { identifier } from "../../src/core/model";

const projectId = "demo-solano";
const positive = z.number().int().positive().safe();
const revision = z.object({
  revision: positive, size: positive.max(8 * 1024 * 1024), sha256: z.string().regex(/^[a-f0-9]{64}$/),
}).strict();
const manifest = z.object({
  version: z.literal(1), scoreId: identifier, head: positive, revisions: z.array(revision).min(1),
}).strict();

const selected = z.object({
  revision: positive, name: z.string().regex(/^[^\u0000-\u001f\u007f]*$/).trim().min(1).max(80).optional(),
  restoredFrom: positive.optional(), updated: z.number().int().nonnegative().safe().optional(),
  checkpoint: z.enum(["structure", "restore", "drive", "import"]).optional(),
}).strict();
const saved = revision.extend(selected.shape);
const sparse = z.object({
  version: z.literal(2), scoreId: identifier, head: positive, count: positive,
  revisions: z.array(saved).min(1),
}).strict().refine(value => value.count === value.revisions.length &&
  value.head === value.revisions.at(-1)?.revision &&
  value.revisions.every((entry, index, rows) =>
    entry.revision > (rows[index - 1]?.revision ?? 0) &&
    (entry.restoredFrom === undefined || entry.restoredFrom < entry.revision)),
  "A seleção de revisões está incompleta ou fora de ordem.");
export type Selection = z.infer<typeof selected>;

export function checkEnvironment(env: NodeJS.ProcessEnv) {
  const stage = env.SOLANO_RECOVERY_STAGE;
  if ((stage !== "source" && stage !== "target") || env.K_SERVICE || env.NODE_ENV === "production" ||
      env.GCLOUD_PROJECT !== projectId || (env.GOOGLE_CLOUD_PROJECT && env.GOOGLE_CLOUD_PROJECT !== projectId) ||
      env.FIREBASE_AUTH_EMULATOR_HOST !== (stage === "source" ? "127.0.0.1:19099" : "127.0.0.1:29099") ||
      env.FIRESTORE_EMULATOR_HOST !== (stage === "source" ? "127.0.0.1:18080" : "127.0.0.1:28080")) {
    throw new Error("Este ensaio requer os dois emuladores locais do projeto de demonstração.");
  }
  return { stage, projectId };
}

function digest(bytes: Uint8Array) {
  return createHash("sha256").update(bytes).digest("hex");
}

async function readCopy(scoreId: string, bytes: Uint8Array) {
  const copy = await readProject(bytes);
  if (copy.status !== "ok" || copy.project.score.id !== scoreId) {
    throw new Error("Projeto incompatível com o manifesto da cópia.");
  }
  return copy.project;
}

/** As posições no histórico da conta independem do contador de edições dentro da obra. */
export function describeBackup(scoreId: string, files: readonly Uint8Array[]): Promise<z.infer<typeof manifest>>;
export function describeBackup(scoreId: string, files: readonly Uint8Array[],
  keep: readonly Selection[]): Promise<z.infer<typeof sparse>>;
export async function describeBackup(scoreId: string, files: readonly Uint8Array[], keep?: readonly Selection[]) {
  if (keep && keep.length !== files.length) throw new Error("A seleção de revisões está incompleta.");
  const revisions: z.infer<typeof saved>[] = [];
  for (const [index, bytes] of files.entries()) {
    await readCopy(scoreId, bytes);
    const item = keep ? selected.parse(keep[index]) : { revision: index + 1 };
    revisions.push({ ...item, size: bytes.length, sha256: digest(bytes) });
  }
  if (keep) return sparse.parse({
    version: 2, scoreId, head: revisions.at(-1)?.revision, count: files.length, revisions,
  });
  return manifest.parse({ version: 1, scoreId, head: revisions.length, revisions });
}

/** Nenhum pedido de gravação antes de validar todas as revisões, inclusive a última. */
export async function restoreBackup(
  value: unknown, files: readonly (Uint8Array | undefined)[],
  save: (project: Project, revision: number, origin?: Selection) => Promise<void>,
  reference?: string,
): Promise<Project[]> {
  // Nos lotes simultâneos o controlador conserva uma referência independente
  // por destino. Conferir inclusive a ordem, os nomes e os marcos da seleção.
  if (reference !== undefined && createHash("sha256").update(JSON.stringify(value) ?? "").digest("hex") !== reference)
    throw new Error("O manifesto não corresponde à referência do lote.");
  const data = z.union([manifest, sparse]).parse(value);
  if (files.length !== data.revisions.length || (data.version === 1 && data.head !== files.length))
    throw new Error("O conjunto de revisões está incompleto.");
  const projects: Project[] = [];
  for (const [index, entry] of data.revisions.entries()) {
    const bytes = files[index];
    if ((data.version === 1 && entry.revision !== index + 1) ||
        !bytes || bytes.length !== entry.size || digest(bytes) !== entry.sha256) {
      throw new Error("Falha de integridade na revisão " + entry.revision + ".");
    }
    projects.push(await readCopy(data.scoreId, bytes));
  }
  for (const [index, project] of projects.entries()) {
    if (data.version === 1) await save(project, index + 1);
    else {
      const { size, sha256, ...origin } = data.revisions[index]!;
      await save(project, origin.revision, origin);
    }
  }
  return projects;
}
