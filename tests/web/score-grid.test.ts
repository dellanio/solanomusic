import { expect, test } from "vitest";
import { parseProject, readProject, writeProject, type Project } from "../../src/core/archive";
import { staffs } from "../../src/core/model";
import { addPickup } from "../../src/core/pickup";
import { copyRegion, makeTriplet } from "../../src/core/region";
import { addLyrics } from "../../src/core/lyrics";
import { createScore, duplicate, reorder, writeAt } from "../../src/web/music";
import { edit, defaults } from "../../src/web/edit";
import { byId } from "../../src/web/catalog";

const duet = () => createScore("Grade", ["flute", "clarinet", "piano"], 4);
const left = (p: Project) => staffs(p.score).at(-1)!;
const selected = (p: Project) => ({
  voiceId: left(p).measures[0]!.voices[0]!.id,
  start: [0, 1] as const,
  ids: [] as string[],
});

test("SM-36 fórmulas e inclusão de compassos na mão esquerda mantêm a grade", () => {
  const p = duet();
  edit(p, selected(p), byId.get("meter-3/4")!, 0, defaults);
  for (const s of staffs(p.score)) expect(s.measures[0]!.meter).toEqual([3, 4]);
  const add = [...byId.values()].find(c => c.value === "addMeasure")!;
  const next = edit(p, selected(p), add, 0, defaults);
  expect(next.voiceId).toBe(left(p).measures[1]!.voices[0]!.id);
  expect(staffs(parseProject(p).score).map(s => s.measures.length)).toEqual([5, 5, 5, 5]);
});

test("SM-20 duplicar e mover exercícios preserva as outras partes e a letra da segunda pauta", () => {
  const p = duet();
  const v = left(p).measures[0]!.voices[0]!;
  const id = writeAt(v, [0,1], [1,4], 48);
  p.score = addLyrics(p.score,v.id,id,1,"Som");
  const main = p.score.parts[0]!.measures;
  p.layouts.breaks = [main[0]!.id, main[2]!.id];
  duplicate(p,0);
  reorder(p,2,0);
  const ms = left(parseProject(p)).measures;
  expect(ms[0]!.voices[0]!.events[0]!.kind).toBe("rest");
  for (const index of [2,4])
    expect(ms[index]!.voices[0]!.events[0]).toMatchObject({midi:48, lyric:"Som"});
  expect(ms[4]!.voices[0]!.events[0]!.id).not.toBe(id);
});

test("M02 e M05 anacruse e tercina copiada de uma parte para a outra no tempo dois", async () => {
  const p = duet();
  const from = left(p).measures[0]!.voices[0]!;
  const to = p.score.parts[1]!.measures[0]!.voices[0]!;
  const note = writeAt(from, [1,4], [1,4], 60);
  p.score = makeTriplet(p.score,note);
  const ids = left(p).measures[0]!.voices[0]!.events.filter(e => e.tuplet).map(e => e.id);
  expect(() => copyRegion(p.score,ids.slice(0,2),{voiceId:to.id,start:[1,4]})).toThrow();
  p.score = copyRegion(p.score,ids,{voiceId:to.id,start:[1,4]});
  p.score = addPickup(p.score,[1,16]);
  for (const s of staffs(p.score)) expect(s.measures[0]!.pickup).toEqual([1,16]);
  const notes = p.score.parts[1]!.measures[1]!.voices[0]!.events.filter(e=>e.kind==="note");
  expect(notes.map(e=>[e.duration,e.midi])).toEqual(Array.from({length:3},()=>[[1,12],60]));
  expect(await readProject(await writeProject(p))).toEqual({status:"ok",project:p});
});
