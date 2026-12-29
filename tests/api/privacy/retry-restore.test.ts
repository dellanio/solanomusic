import { expect, test } from "vitest";
import { pathOf, userPath } from "../../../src/api/scores";
import { day, other, owner, path, setup } from "./fixture";

const root = pathOf(owner, "pauta");
const restore = path + "/restore";
const command = { base: 2, from: 1, operationId: "recuperar" };

async function restored() {
  const env = await setup();
  const { save, call, clock, project } = env;
  await save(0);
  clock.now += 29 * day;
  project.score.title = "Segunda edição";
  await save(1);
  const first = await call(restore, command);
  expect(first.status).toBe(200);
  expect(first.data).toMatchObject({ revision: 3, restoredFrom: 1 });
  return { ...env, first };
}

test("SM-27 · confirma o mesmo pedido após vencer e eliminar a origem, sem repetir a escrita", async () => {
  const { first, call, save, rows, clock, move } = await restored();
  clock.now += day;
  expect((await call(path + "/revisions/1")).status).toBe(404);
  expect((await call(restore, command)).data).toEqual(first.data);
  await save(3);
  await call(path + "/revisions");
  expect(rows.has(root + "/revisions/1")).toBe(false);
  const before = structuredClone(rows);
  expect((await call(restore, command)).data).toEqual(first.data);
  expect((await call(restore, { ...command, operationId: "outra" })).status).toBe(404);
  expect((await call(restore, { ...command, from: 2 })).status).toBe(409);
  expect((await call(restore, command, other)).status).toBe(404);
  expect(rows).toEqual(before);
  expect((await move(4)).status).toBe(200);
  expect((await call(restore, command)).status).toBe(404);
  rows.set(userPath(owner), { closing: true });
  expect((await call(restore, command)).status).toBe(423);
});

test("SM-27 · a confirmação não reabre os blocos da origem nem autoriza restaurar de novo", async () => {
  const { first, call, rows } = await restored();
  rows.delete(root + "/revisions/1/solanoChunks/0");
  expect((await call(restore, command)).data).toEqual(first.data);
  expect((await call(restore, { ...command, base: 3, operationId: "outra" })).data)
    .toMatchObject({ code: "revision_damaged", revision: 1 });
});

test.each([{ revision: 2 }, { restoredFrom: 2 }, { updated: 0 }])(
  "SM-27 · recusa confirmar um recibo incompatível com a restauração (%j)", async change => {
    const { call, rows } = await restored();
    Object.assign(rows.get(root + "/operations/o_recuperar") as object, change);
    const before = structuredClone(rows);
    expect((await call(restore, command)).data).toMatchObject({ code: "revision_damaged", revision: 3 });
    expect(rows).toEqual(before);
  },
);

test("SM-27 · não confirma o destino que saiu da janela de retenção", async () => {
  const { call, rows, save, clock } = await restored();
  await save(3);
  expect((await call(path + "/name", { revision: 1, base: 4, label: "Ensaio", previous: "" })).status).toBe(200);
  clock.now += 30 * day;
  expect(rows.has(root + "/operations/o_recuperar")).toBe(true);
  expect((await call(restore, command)).status).toBe(404);
});

test("SM-27 · nova tentativa termina e a origem expira durante a primeira leitura", async () => {
  const { call, save, clock, scores, rows } = await setup();
  await save(0);
  clock.now += 29 * day;
  await save(1);
  const load = scores.load.bind(scores);
  scores.load = async (...args) => {
    scores.load = load;
    const second = await scores.save(owner, "pauta", command, true);
    expect(second.revision).toBe(3);
    clock.now += day;
    await scores.history(owner, "pauta");
    return load(...args);
  };
  const first = await call(restore, command);
  expect(rows.has(root + "/revisions/1")).toBe(false);
  expect(first.status).toBe(200);
  expect(first.data).toEqual({ revision: 3, restoredFrom: 1, updated: clock.now - day });
  expect((await call(path + "/revisions")).data.revisions).toMatchObject([{ revision: 3 }, { revision: 2 }]);
});
