import { expect, test } from "vitest";
import { userPath } from "../../../src/api/scores";
import { setup, owner, other, path } from "./fixture";

const placement = { base: 1, version: 0, folder: " Coral ", favorite: true, tags: ["Ensaio", " São João "] };
const organized = { folder: "Coral", favorite: true, tags: ["Ensaio", "São João"], version: 1 };

test("o índice da conta descreve a partitura sem levar eventos ou letras para a lista", async () => {
  const { call, project, save } = await setup();
  project.layouts.composer = "Áurea Lima";
  project.layouts.arranger = "Rui";
  project.score.parts[0]!.measures[0]!.voices[0]!.events = [{
    id: "cantada", kind: "note", midi: 67, start: [0, 1], duration: [1, 1], lyric: "ensaio privado",
  }];
  expect((await save(0)).status).toBe(200);
  const own = (await call("/scores")).data.scores;
  expect(own[0]?.card).toMatchObject({
    composer: "Áurea Lima", arranger: "Rui", instruments: [project.instruments[0]!.name],
    bars: 2, meter: "4/4", thumbnail: [67], folder: "", tags: [], favorite: false, version: 0,
  });
  expect(JSON.stringify(own)).not.toMatch(/ensaio privado|cantada|events|voices|operationId/);
  expect((await call("/scores", undefined, other)).data.scores).toEqual([]);
});

test("a organização é condicional, independente da música e mantida ao restaurar da lixeira", async () => {
  const { call, project, save, move, rows } = await setup();
  const start = await save(0);
  const update = (fields: object, uid = owner) => call(path + "/organize", fields, uid);
  expect((await update(placement, other)).status).toBe(404);
  for (const bad of [{ uid: other }, { folder: "../pasta" }, { tags: ["Coro", "córo"] },
    { tags: ["x".repeat(49)] }, { tags: Array(17).fill("ensaio") }, { favorite: "sim" }])
    expect((await update({ ...placement, ...bad })).status).toBe(400);
  const keys = [...rows.keys()];
  const moved = await update(placement);
  expect(moved.data).toMatchObject({ id: "pauta", revision: 1, updated: start.data.updated, card: organized });
  expect((await update(placement)).data).toEqual(moved.data);
  expect((await update({ ...placement, folder: "Diferente" })).status).toBe(409);
  expect([...rows.keys()]).toEqual(keys);
  expect((await call(path)).data.project).toEqual(project);
  expect((await call(path + "/revisions")).data.revisions).toHaveLength(1);

  project.score.title = "Nova identificação";
  await save(1);
  expect((await update({ ...placement, version: 1 })).status).toBe(409);
  expect((await call("/scores")).data.scores[0]).toMatchObject({ title: project.score.title, card: organized });
  const gone = await move(2);
  expect((await update({ ...placement, base: 2, version: 1 })).status).toBe(404);
  expect((await call(path + "/recover", {
    base: 2, trashId: gone.data.trashId, operationId: "desfazer",
  })).status).toBe(200);
  expect((await call("/scores")).data.scores[0].card).toMatchObject(organized);
  expect((await update({ base: 2, version: 1, folder: "", tags: [], favorite: false })).data.card)
    .toMatchObject({ version: 2, folder: "", tags: [], favorite: false });
});

test("dados legados ganham uma ficha sem criar outra revisão", async () => {
  const { call, rows, save, project } = await setup();
  await save(0);
  const key = userPath(owner) + "/scores/s_pauta";
  const original = rows.get(key) as { card?: unknown };
  delete original.card;
  expect((await call("/scores")).data.scores[0]?.card?.instruments).toEqual([project.instruments[0]!.name]);
  expect((await call(path)).data.revision).toBe(1);
});
