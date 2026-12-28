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
export async function describeBackup(scoreId: string, files: readonly Uint8Array[]) {
  const revisions: z.infer<typeof revision>[] = [];
  for (const [index, bytes] of files.entries()) {
    await readCopy(scoreId, bytes);
    revisions.push({ revision: index + 1, size: bytes.length, sha256: digest(bytes) });
  }
  return manifest.parse({ version: 1, scoreId, head: revisions.length, revisions });
}

/** Nenhum pedido de gravação antes de validar todas as revisões, inclusive a última. */
export async function restoreBackup(
  value: unknown, files: readonly (Uint8Array | undefined)[],
  save: (project: Project, revision: number) => Promise<void>,
): Promise<Project[]> {
  const data = manifest.parse(value);
  if (data.head !== files.length || data.head !== data.revisions.length) {
    throw new Error("O conjunto de revisões está incompleto.");
  }
  const projects: Project[] = [];
  for (const [index, entry] of data.revisions.entries()) {
    const bytes = files[index];
    if (entry.revision !== index + 1 || !bytes || bytes.length !== entry.size || digest(bytes) !== entry.sha256) {
      throw new Error("Falha de integridade na revisão " + (index + 1) + ".");
    }
    projects.push(await readCopy(data.scoreId, bytes));
  }
  for (const [index, project] of projects.entries()) await save(project, index + 1);
  return projects;
}
