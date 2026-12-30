import { expect, test } from "vitest";
import { userPath } from "../../../src/api/scores";
import { day, other, owner, path, setup } from "./fixture";

const name = (revision: number, label: string, base = 3, previous = "") => ({ base, revision, label, previous });

test("a janela móvel mantém a última revisão e versões nomeadas, sem restaurar uma revisão vencida", async () => {
  const { save, clock, call, rows, project } = await setup();
  const first = structuredClone(project);
  await save(0);
  project.score.title = "Edição intermediária";
  const second = await save(1);
  project.score.title = "Edição atual";
  await save(2);
  await save(0, other);
  expect((await call(path + "/name", name(1, "Ensaio", 1), other)).status).toBe(200);
  expect((await call(path + "/name", name(1, "Abertura", 2))).status).toBe(409);
  expect((await call(path + "/name", name(1, "  Abertura  "))).data).toMatchObject({ revision: 1, name: "Abertura" });
  expect((await call(path + "/name", name(1, "Abertura"))).status).toBe(200);
  expect((await call(path + "/name", name(1, "Desatualizado"))).status).toBe(409);
  expect((await call(path + "/name", name(2, "x".repeat(81)))).status).toBe(400);
  clock.now = second.data.updated + 30 * day - 1;
  expect((await call(path + "/revisions/2")).status).toBe(200);
  clock.now++;
  expect((await call(path + "/revisions/2")).status).toBe(404);
  expect((await call(path + "/name", name(2, "Tarde"))).status).toBe(404);
  expect((await call(path + "/restore", { base: 3, from: 2, operationId: "antiga" })).status).toBe(404);
  expect((await call("/exports", {
    scoreId: "pauta", revisionId: 2, operationId: "antiga", format: "solano",
  })).status).toBe(404);
  clock.now += 60 * day;
  const history = (await call(path + "/revisions")).data.revisions;
  expect(history).toMatchObject([{ revision: 3 }, { revision: 1, name: "Abertura" }]);
  const root = userPath(owner) + "/scores/s_pauta";
  expect([...rows.keys()].filter(k => k.startsWith(root + "/revisions/2"))).toEqual([]);
  expect(rows.has(root + "/operations/o_r2")).toBe(false);
  expect((await call(path)).data.project).toEqual(project);
  expect((await call(path + "/revisions", undefined, other)).data.revisions).toMatchObject([
    { revision: 1, name: "Ensaio" },
  ]);
  const command = { base: 3, from: 1, operationId: "reabrir" };
  const restored = await call(path + "/restore", command);
  expect(restored.data).toMatchObject({ revision: 4, restoredFrom: 1 });
  expect((await call(path + "/restore", command)).data).toEqual(restored.data);
  expect((await call(path)).data.project).toEqual(first);
  expect((await call(path + "/revisions")).data.revisions[0]).toMatchObject({ revision: 4, restoredFrom: 1 });
  expect((await call(path + "/name", name(1, "", 4, "Abertura"))).status).toBe(200);
  expect((await call(path + "/revisions/1")).status).toBe(404);
});

test("versões de uma obra na lixeira ficam bloqueadas, inclusive para nomeação", async () => {
  const { save, call, move } = await setup();
  await save(0);
  const saved = name(1, "Primeira leitura", 1);
  expect((await call(path + "/name", saved)).status).toBe(200);
  const deleted = await move();
  expect((await call(path + "/name", name(1, "", 1, "Primeira leitura"))).status).toBe(404);
  expect((await call(path + "/recover", { base: 1, operationId: "voltar", trashId: deleted.data.trashId })).status).toBe(200);
  expect((await call(path + "/revisions")).data.revisions).toMatchObject([{ name: "Primeira leitura" }]);
});

test.each([{ digest: undefined }, { updated: 0 }, { restoredFrom: 1 }, { revision: 1 }])(
  "SM-60 · um recibo ambíguo da revisão vencida não bloqueia as demais (%j)", async change => {
    const { save, call, rows, clock } = await setup();
    for (const base of [0, 1, 2]) await save(base);
    expect((await call(path + "/name", name(1, "Ensaio"))).status).toBe(200);
    clock.now += 31 * day;
    const root = userPath(owner) + "/scores/s_pauta";
    const key = root + "/operations/o_r2";
    const receipt = { ...rows.get(key) as object, ...change };
    rows.set(key, receipt);
    const history = await call(path + "/revisions");
    expect(history.status).toBe(200);
    expect(history.data.revisions).toMatchObject([{ revision: 3 }, { revision: 1, name: "Ensaio" }]);
    expect(rows.get(key)).toEqual(receipt);
    expect(rows.has(root + "/revisions/2")).toBe(false);
    expect(rows.has(root + "/revisions/2/solanoChunks/0")).toBe(false);
    expect((await call(path + "/revisions/1")).status).toBe(200);
    expect((await call(path)).status).toBe(200);
  },
);

test("SM-24 · um recibo órfão não confirma um salvamento após a limpeza", async () => {
  const { save, clock, rows, call } = await setup();
  await save(0);
  await save(1);
  const root = userPath(owner) + "/scores/s_pauta";
  const key = root + "/operations/o_r1";
  Object.assign(rows.get(key) as object, { updated: 0 });
  clock.now += 31 * day;
  await call(path + "/revisions");
  expect(rows.has(key)).toBe(true);
  expect(rows.has(root + "/revisions/1")).toBe(false);
  const before = structuredClone(rows);
  expect((await save(0)).status).toBe(404);
  expect(rows).toEqual(before);
});

test.each([{ revision: 2 }, { updated: 0 }, { restoredFrom: 1 }])(
  "SM-24 · um recibo divergente não confirma uma gravação (%j)", async change => {
    const { save, rows } = await setup();
    await save(0);
    await save(1);
    const key = userPath(owner) + "/scores/s_pauta/operations/o_r1";
    Object.assign(rows.get(key) as object, change);
    const before = structuredClone(rows);
    expect((await save(0)).data).toMatchObject({ code: "revision_damaged", revision: 1 });
    expect(rows).toEqual(before);
  },
);
