import { expect, test, vi } from "vitest";
import { userPath } from "../../../src/api/scores";
import { setup, day, other, owner, path } from "./fixture";

const location = (uid: string) => userPath(uid) + "/scores/s_pauta";
const recover = (trashId: string, base = 1) => ({ base, operationId: "recuperar", trashId });

test("a lixeira bloqueia URLs antigas e recibos, preserva a revisão e separa os titulares", async () => {
  const { save, move, call, clock, project } = await setup();
  expect((await save(0)).status).toBe(200);
  expect((await save(1)).status).toBe(200);
  expect((await move(1)).status).toBe(409);
  expect((await move(2, "mover", other)).status).toBe(404);
  expect((await call(path + "/trash", { base: 2, operationId: "x", uid: other })).status).toBe(400);
  const first = await move(2);
  expect(first.status).toBe(200);
  expect(first.data).toMatchObject({
    title: project.score.title, revision: 2, deletedAt: clock.now, expiresAt: clock.now + 30 * day,
    trashId: expect.any(String),
  });
  clock.now += day;
  expect((await move(2)).data).toEqual(first.data);
  expect((await call("/scores")).data).toEqual({ scores: [] });
  expect((await call("/trash")).data).toEqual({ scores: [first.data] });
  expect((await call("/trash", undefined, other)).data).toEqual({ scores: [] });
  for (const suffix of ["", "/revisions", "/revisions/1", "/revisions/2"]) {
    const denied = await call(path + suffix);
    expect(denied.status).toBe(404);
    expect(JSON.stringify(denied.data)).not.toContain(project.score.title);
  }
  expect((await save(0)).status).toBe(404);
  expect((await save(2)).status).toBe(404);
  expect((await call(path + "/restore", { base: 2, operationId: "copiar", from: 1 })).status).toBe(404);
  const undo = recover(first.data.trashId, 2);
  expect((await call(path + "/recover", undo, other)).status).toBe(404);
  expect((await call(path + "/recover", { ...undo, trashId: "antiga" })).status).toBe(409);
  const restored = await call(path + "/recover", undo);
  expect(restored.status).toBe(200);
  expect(restored.data).toMatchObject({ id: "pauta", revision: 2 });
  expect((await call(path + "/recover", undo)).data).toEqual(restored.data);
  expect((await move(2)).data).toEqual(first.data);
  expect((await call("/trash")).data).toEqual({ scores: [] });
  expect((await call(path)).data).toMatchObject({ project, revision: 2 });
  expect((await call(path + "/revisions")).data.revisions).toHaveLength(2);
  expect((await save(2)).status).toBe(200);
});

test("no limite de 30 dias expira e remove blocos, revisões e operações apenas da titular", async () => {
  const { save, move, call, clock, rows } = await setup();
  await save(0);
  await save(0, other);
  const moved = await move();
  expect(moved.status).toBe(200);
  clock.now += 30 * day - 1;
  expect((await call("/trash")).data.scores).toHaveLength(1);
  clock.now++;
  expect((await call(path + "/recover", recover(moved.data.trashId))).status).toBe(404);
  expect((await call("/trash")).data).toEqual({ scores: [] });
  expect([...rows.keys()].filter(key => key.startsWith(location(owner)))).toEqual([]);
  expect((await call(path, undefined, other)).data.revision).toBe(1);
});

test("descarte explícito exige confirmação, isola falha parcial e retoma a remoção", async () => {
  const { save, move, call, clock, rows } = await setup();
  await save(0);
  const moved = await move();
  expect(moved.status).toBe(200);
  const action = { base: 1, trashId: moved.data.trashId, confirm: "EXCLUIR" };
  expect((await call(path + "/discard", { ...action, confirm: "" })).status).toBe(400);
  expect((await call(path + "/discard", action, other)).status).toBe(404);
  expect((await call(path + "/discard", { ...action, trashId: "outra" })).status).toBe(409);
  clock.fail = location(owner) + "/revisions";
  const failed = await call(path + "/discard", action);
  expect(failed.status).toBe(503);
  expect(JSON.stringify(failed.data)).not.toContain("solanoUsers");
  expect((await call(path + "/recover", recover(action.trashId))).status).toBe(404);
  expect((await call(path + "/revisions/1")).status).toBe(404);
  expect((await call("/trash")).data.scores).toHaveLength(0);
  expect([...rows.keys()].filter(key => key.startsWith(location(owner)))).toEqual([]);
});

test("ao excluir, nenhuma entrega já pronta, enfileirada ou tardia volta a aparecer", async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let interrupted = false;
  const { call, save, move, rows } = await setup({ renderers: {
    pdf: async (_p, _request, signal) => {
      signal.addEventListener("abort", () => { interrupted = true; });
      await gate;
      return Uint8Array.of(1,2,3);
    },
  } });
  await save(0);
  async function job(operationId: string, format: "solano" | "pdf") {
    const response = await call("/exports", { operationId, scoreId: "pauta", revisionId: 1, format });
    expect(response.status).toBe(202);
    return "/jobs/" + response.data.jobId;
  }
  try {
    const ready = await job("a", "solano");
    await vi.waitFor(async () => expect((await call(ready)).data.status).toBe("ready"));
    const active = await job("b", "pdf");
    await vi.waitFor(async () => expect((await call(active)).data.status).toBe("processing"));
    const waiting = await job("c", "solano");
    const moved = await move();
    expect(moved.status).toBe(200);
    expect(interrupted).toBe(true);
    release();
    expect((await call("/exports", {
      operationId: "d", scoreId: "pauta", revisionId: 1, format: "solano",
    })).status).toBe(404);
    expect((await call(path + "/recover", recover(moved.data.trashId))).status).toBe(200);
    for (const url of [ready, active, waiting]) {
      expect((await call(url)).status).toBe(404);
      expect((await call(url + "/download")).status).toBe(404);
    }
    expect([...rows.keys()].filter(k => k.includes("/exports/j_"))).toEqual([]);
  } finally {
    release();
  }
});
