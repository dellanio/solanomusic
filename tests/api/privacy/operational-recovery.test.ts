import { createHash } from "node:crypto";
import { expect, test, vi } from "vitest";
import { writeProject } from "../../../src/core/archive";
import { describeBackup, restoreBackup } from "../../../tools/qa/recovery";
import { pathOf } from "../../../src/api/scores";
import { setup, owner, path } from "./fixture";

test("SM-60 · a seleção mantém data, nome e motivo do marco sem renumerar restaurações", async () => {
  const { project } = await setup();
  const bytes = await writeProject(project);
  const copies = [bytes, bytes, bytes, bytes];
  const entries = [
    { revision: 3, updated: 1, name: "Aula 1", checkpoint: "structure" as const },
    { revision: 7, updated: 2, checkpoint: "drive" as const },
    { revision: 9, updated: 3, checkpoint: "restore" as const },
    { revision: 18, updated: 4, restoredFrom: 3, checkpoint: "import" as const },
  ];
  const manifest = await describeBackup("pauta", copies, entries);
  const save = vi.fn(async () => {});
  await restoreBackup(manifest, copies, save);
  entries.forEach((entry, n) =>
    expect(save).toHaveBeenNthCalledWith(n + 1, project, entry.revision, entry));
  expect(manifest).toMatchObject({ version: 2, count: 4, head: 18, revisions: entries });
});

test("SM-60 · a falha de integridade aponta para o número original, inclusive com lacunas", async () => {
  const { project } = await setup();
  const bytes = await writeProject(project);
  const manifest = await describeBackup("pauta", [bytes, bytes], [{ revision: 3 }, { revision: 18 }]);
  const save = vi.fn(async () => {});
  await expect(restoreBackup(manifest, [bytes, undefined], save)).rejects.toThrow(/revisão 18/);
  expect(save).not.toHaveBeenCalled();
});

test("SM-60 · os nomes do manifesto devem ser aceitos pelo histórico antes da primeira gravação", async () => {
  const { project } = await setup();
  const bytes = await writeProject(project);
  const manifest = await describeBackup("pauta", [bytes, bytes], [{ revision: 1 }, { revision: 4 }]);
  const save = vi.fn(async () => {});
  const invalid = { ...manifest.revisions[1], name: "Nome\ninválido" };
  await expect(restoreBackup({ ...manifest, revisions: [manifest.revisions[0], invalid] },
    [bytes, bytes], save)).rejects.toThrow();
  expect(save).not.toHaveBeenCalled();
});

test.each([true, false])("SM-60 · um bloco vazio adicional invalida o índice da revisão, legado = %s", async legacy => {
  const { rows, call, save } = await setup();
  await save(0);
  const revision = pathOf(owner, "pauta") + "/revisions/1";
  const record = rows.get(revision) as Record<string, unknown>;
  if (legacy) delete record.archiveSha256;
  // Os bytes concatenados ainda são os mesmos. A divisão em blocos é inválida.
  record.chunks = 2;
  rows.set(revision + "/solanoChunks/1", { bytes: new Uint8Array() });
  const response = await call(path);
  expect(response.status).toBe(500);
  expect(response.data).toMatchObject({ code: "revision_damaged", revision: 1 });
});

test("SM-60 · uma referência fora do lote detecta trocas de titulares ou do nome de uma revisão", async () => {
  const { project } = await setup();
  const original = await writeProject(project);
  project.layouts.composer = "Identidade musical diferente";
  const other = await writeProject(project);
  const first = await describeBackup("pauta", [original], [{ revision: 3, name: "Aula" }]);
  const second = await describeBackup("pauta", [other], [{ revision: 3, name: "Aula" }]);
  const changed = { ...first, revisions: [{ ...first.revisions[0], name: "Outro nome" }] };
  const reference = createHash("sha256").update(JSON.stringify(first)).digest("hex");
  const save = vi.fn(async () => {});
  const restore: (...args: [...Parameters<typeof restoreBackup>, string]) => Promise<unknown> = restoreBackup;
  await expect(restore(second, [other], save, reference)).rejects.toThrow(/referência/i);
  await expect(restore(changed, [original], save, reference)).rejects.toThrow(/referência/i);
  await expect(restore(first, [original], save, "")).rejects.toThrow(/referência/i);
  expect(save).not.toHaveBeenCalled();
  await restore(first, [original], save, reference);
  expect(save).toHaveBeenCalledTimes(1);
});
