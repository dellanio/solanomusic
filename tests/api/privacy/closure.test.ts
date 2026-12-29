import { expect, test } from "vitest";
import { userPath } from "../../../src/api/scores";
import { setup, owner, other, path } from "./fixture";

const confirm = { confirm: "ENCERRAR" };
const endpoint = "/account/close";

test("a confirmação só vale para a conta autenticada e exige entrada recente", async () => {
  const { call, clock, removed, save } = await setup();
  await save(0);
  expect((await call("/account")).data).toEqual({ id: owner, email: owner + "@example.test", provider: "google.com" });
  expect((await call(endpoint, { ...confirm, uid: other })).status).toBe(400);
  expect((await call(endpoint, { confirm: "" })).status).toBe(400);
  clock.authAge = 301_000;
  expect((await call(endpoint, confirm)).status).toBe(428);
  clock.authAge = -120_000;
  expect((await call(endpoint, confirm)).status).toBe(428);
  expect(removed.size).toBe(0);
  expect((await call(path)).data.revision).toBe(1);
});

test("a conta em descarte recusa leituras e escritas e retoma mesmo após uma falha parcial", async () => {
  const { call, save, move, clock, removed, rows, scores, project } = await setup();
  await save(0);
  await save(0, other);
  const root = userPath(owner);
  await move();
  const copy = structuredClone(project);
  copy.score.id = "outra";
  const fresh = { project: copy, base: 0, operationId: "outra" };
  expect((await call("/scores/outra/revisions", fresh)).status).toBe(200);
  expect((await call("/exports", {
    scoreId: "outra", revisionId: 1, operationId: "arquivo", format: "solano",
  })).status).toBe(202);
  clock.fail = root + "/scores";
  const failed = await call(endpoint, confirm);
  expect(failed.status).toBe(503);
  expect(JSON.stringify(failed.data)).not.toContain(root);
  expect(removed.size).toBe(0);
  for (const url of ["/scores", "/trash", "/scores/outra", "/account"])
    expect((await call(url)).status).toBe(423);
  expect((await save(1)).status).toBe(423);
  await expect(scores.save(owner, "outra", fresh)).rejects.toMatchObject({ status: 423 });
  expect((await call(path, undefined, other)).data.project).toEqual(project);
  clock.failIdentity = true;
  expect((await call(endpoint, confirm)).status).toBe(503);
  expect(removed.size).toBe(0);
  expect((await call("/scores")).status).toBe(423);
  clock.failIdentity = false;
  expect((await call(endpoint, confirm)).data).toEqual({ closed: true });
  expect(removed).toEqual(new Set([owner]));
  expect((await call("/account")).status).toBe(401);
  // Uma requisição antiga que já passou pela autenticação não pode recriar o acervo.
  await expect(scores.save(owner, "outra", fresh)).rejects.toMatchObject({ status: 401 });
  expect([...rows.keys()].filter(k => k === root || k.startsWith(root + "/"))).toEqual([]);
  expect((await call(path, undefined, other)).data.project).toEqual(project);
});
