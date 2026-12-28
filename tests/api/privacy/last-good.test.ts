import { expect, test } from "vitest";
import { pathOf } from "../../../src/api/scores";
import { day, other, owner, path, setup } from "./fixture";

const root = pathOf(owner, "pauta");
const metadata = (n: number) => root + "/revisions/" + n;
const chunk = (n: number) => metadata(n) + "/solanoChunks/0";

test.each(["bloco ausente", "bytes inválidos", "troca de revisões", "índice inválido", "índice ausente"])(
  "SM-27 · isolar %s sem ocultar versões anteriores ou expor conteúdo", async fault => {
    const { rows, project, call, save } = await setup();
    const first = structuredClone(project);
    await save(0);
    // Mesmo título, ID e modelo válido. Uma troca completa de blocos pode
    // passar pelas verificações internas do arquivo da outra revisão.
    project.layouts.composer = "Autoria da versão danificada";
    await save(1);
    if (fault === "bloco ausente") rows.delete(chunk(2));
    if (fault === "bytes inválidos") rows.set(chunk(2), { bytes: new Uint8Array([1, 2, 3]) });
    if (fault === "troca de revisões") rows.set(chunk(2), rows.get(chunk(1)));
    if (fault === "índice inválido") rows.set(metadata(2), { revision: 2, chunks: -1 });
    if (fault === "índice ausente") rows.delete(metadata(2));
    const original = structuredClone(rows);
    for (const endpoint of [path, path + "/revisions/2"]) {
      const response = await call(endpoint);
      expect(response.status).toBe(500);
      expect(response.data).toEqual({
        code: "revision_damaged", revision: 2, error: expect.stringMatching(/revisão/i),
      });
      expect(JSON.stringify(response.data)).not.toMatch(/Autoria|Partitura de controle|s_pauta|solanoChunks|credencial/);
      const separate = await call(endpoint, undefined, other);
      expect(separate.status).toBe(404);
      expect(separate.data).not.toHaveProperty("code");
    }
    const history = await call(path + "/revisions");
    expect(history.status).toBe(200);
    expect(history.data.revisions).toContainEqual(expect.objectContaining({ revision: 1 }));
    expect((await call(path + "/revisions/1")).data.project).toEqual(first);
    expect(rows).toEqual(original);
    const recovery = { base: 2, from: 1, operationId: "resgate" };
    expect((await call(path + "/restore", recovery)).data).toMatchObject({ revision: 3, restoredFrom: 1 });
    expect((await call(path)).data.project).toEqual(first);
  },
);

test("SM-27 · uma revisão antiga sem resumo de arquivo ainda abre e uma inexistente continua sendo 404", async () => {
  const { rows, project, call, save } = await setup();
  await save(0);
  const row = rows.get(metadata(1)) as Record<string, unknown>;
  delete row.archiveSha256;
  expect((await call(path)).data.project).toEqual(project);
  expect((await call(path + "/revisions/2")).status).toBe(404);
});

test("SM-26 · a falha numa obra legada sem ficha não impede abrir as demais", async () => {
  const { rows, project, call, save } = await setup();
  await save(0);
  delete (rows.get(root) as Record<string, unknown>).card;
  rows.delete(chunk(1));
  project.score.id = "valida";
  const saved = await call("/scores/valida/revisions", { project, base: 0, operationId: "outra" });
  expect(saved.status).toBe(200);
  const list = await call("/scores");
  expect(list.status).toBe(200);
  expect(list.data.scores).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: "pauta", damaged: true }),
    expect.objectContaining({ id: "valida", card: expect.objectContaining({ bars: 2 }) }),
  ]));
  expect((await call("/scores/valida")).data.project).toEqual(project);
});

test("SM-27 · marcos de estrutura e restauração preservam nomes e respeitam o histórico móvel", async () => {
  const { project, call, save, clock, rows } = await setup();
  await save(0);
  project.score.title = "Segunda edição";
  await save(1);
  await call(path + "/name", { base: 2, revision: 2, previous: "", label: "Leitura" });
  project.score.parts[0]!.measures.pop();
  expect((await save(2)).status).toBe(200);
  const recovery = { base: 3, from: 1, operationId: "voltar" };
  expect((await call(path + "/restore", recovery)).data).toMatchObject({ revision: 4 });
  expect((await call(path + "/restore", recovery)).data).toMatchObject({ revision: 4 });
  const history = (await call(path + "/revisions")).data.revisions;
  expect(history).toMatchObject([
    { revision: 4, restoredFrom: 1 }, { revision: 3, checkpoint: "restore" },
    { revision: 2, checkpoint: "structure", name: "Leitura" }, { revision: 1 },
  ]);
  expect(history[3]).not.toHaveProperty("checkpoint");
  expect(JSON.stringify(history)).not.toMatch(/archiveSha256|structureHash/);
  clock.now += 31 * day;
  expect((await call(path + "/revisions")).data.revisions).toMatchObject([
    { revision: 4 }, { revision: 2, name: "Leitura", checkpoint: "structure" },
  ]);
  expect(rows.has(chunk(2))).toBe(true);
  expect(rows.has(chunk(3))).toBe(false);
});

test("SM-33 · restauração externa exige uma base confirmada, preserva a obra e marca a revisão anterior", async () => {
  const { project, call, save } = await setup();
  const external = { base: 0, project, operationId: "copiado", origin: "drive" };
  expect((await call(path + "/revisions", external)).status).toBe(400);
  await save(0);
  const title = project.score.title;
  project.score.title = "Outra edição no Drive";
  const restore = { ...external, base: 1 };
  const response = await call(path + "/revisions", restore);
  expect(response.data).toMatchObject({ revision: 2 });
  expect((await call(path + "/revisions", restore)).data).toEqual(response.data);
  expect((await call(path + "/revisions", { ...restore, operationId: "atrasada" })).status).toBe(409);
  expect((await call(path + "/revisions", { base: 1, project, operationId: "copiado" })).status).toBe(409);
  expect((await call(path + "/revisions")).data.revisions).toMatchObject([
    { revision: 2, title: project.score.title }, { revision: 1, title, checkpoint: "drive" },
  ]);
});

test("SM-27 · antes de importar, marcar só a revisão confirmada pelo mesmo proprietário", async () => {
  const { call, save } = await setup();
  await save(0);
  const action = path + "/checkpoint";
  expect((await call(action, { base: 1 }, other)).status).toBe(404);
  expect((await call(action, { base: 2 })).status).toBe(409);
  expect((await call(action, { base: 1, uid: other })).status).toBe(400);
  for (let i = 0; i < 2; i++) expect((await call(action, { base: 1 })).data).toMatchObject({
    revision: 1, checkpoint: "import",
  });
  expect((await call(path + "/revisions")).data.revisions).toMatchObject([{ revision: 1, checkpoint: "import" }]);
});
