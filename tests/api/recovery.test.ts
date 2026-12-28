import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import { writeProject, type Project } from "../../src/core/archive";
import ensemble from "../fixtures/ensemble.json";

type Check = {
  describeBackup(id: string, files: Uint8Array[]): Promise<unknown>;
  restoreBackup(manifest: unknown, files: (Uint8Array | undefined)[],
    save: (project: Project, revision: number) => Promise<void>): Promise<Project[]>;
  checkEnvironment(env: NodeJS.ProcessEnv): { projectId: string; stage: string };
};
const helpers = import.meta.glob<Check>("../../tools/qa/recovery*.ts", { eager: true });
const audit = helpers["../../tools/qa/recovery.ts"];

const origin = {
  SOLANO_RECOVERY_STAGE: "source", GCLOUD_PROJECT: "demo-solano",
  FIRESTORE_EMULATOR_HOST: "127.0.0.1:18080", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:19099",
};

test("SM-60 exige o projeto de demonstração e os dois emuladores locais da etapa", () => {
  expect(audit?.checkEnvironment(origin)).toMatchObject({ projectId: "demo-solano", stage: "source" });
  for (const change of [
    { GCLOUD_PROJECT: "outro" }, { GOOGLE_CLOUD_PROJECT: "outro" }, { NODE_ENV: "production" },
    { SOLANO_RECOVERY_STAGE: "target" }, { K_SERVICE: "servico" },
    { FIRESTORE_EMULATOR_HOST: "db.example:18080" }, { FIREBASE_AUTH_EMULATOR_HOST: "" },
  ]) expect(() => audit?.checkEnvironment({ ...origin, ...change })).toThrow();
});

async function twoVersions() {
  const newer = structuredClone(ensemble);
  newer.score.title = "Última revisão";
  const first = await writeProject(ensemble), last = await writeProject(newer);
  const files = [first, last];
  const manifest = {
    version: 1, scoreId: "ensemble", head: 2,
    revisions: files.map((bytes, i) => ({
      revision: i + 1, size: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"),
    })),
  };
  return { first, last, files, manifest };
}

test("o manifesto preserva a ordem das versões da conta e a integridade de cada .solano", async () => {
  const { files, manifest } = await twoVersions();
  expect(await audit?.describeBackup("ensemble", files)).toEqual(manifest);
  const restored: [number, string][] = [];
  await audit?.restoreBackup(manifest, files, async (p, n) => { restored.push([n, p.score.title]); });
  expect(restored).toEqual([[1, "Ensaio de conjunto"], [2, "Última revisão"]]);
});

test("um arquivo ausente, trocado ou corrompido impede até a primeira gravação", async () => {
  const { first, last, manifest } = await twoVersions();
  const corrupt = last.slice();
  corrupt[40] = corrupt[40]! ^ 1;
  for (const files of [[first], [first, undefined], [first, corrupt], [last, first], [first, last, first]]) {
    const writes: number[] = [];
    const replay = async () => audit?.restoreBackup(manifest, files, async (_, n) => { writes.push(n); });
    await expect(replay()).rejects.toThrow();
    expect(writes).toEqual([]);
  }
});

test("recusa lacunas de revisão, arquivo de outra obra e manifesto com dados de sessão", async () => {
  const { manifest, files } = await twoVersions();
  for (const change of [
    { head: 1 }, { scoreId: "outro" }, { version: 2 }, { uid: "conta" },
    { revisions: [manifest.revisions[0], { ...manifest.revisions[1], revision: 3 }] },
  ]) {
    const replay = async () => audit?.restoreBackup({ ...manifest, ...change }, files, async () => {});
    await expect(replay()).rejects.toThrow();
  }
});
