import { expect, test } from "vitest";
import { parseProject, readProject, writeProject } from "../../../src/core/archive";
import { profile } from "../../../src/core/instruments/profile";
import { staffs } from "../../../src/core/model";
import { addPart, changeMeter, createScore, writeAt } from "../../../src/web/music";

function seven() {
  const p = createScore("Compasso composto", "flute", 2);
  const m = p.score.parts[0]!.measures[0]!;
  changeMeter(m, [7,8]);
  Object.assign(m, {groups: [2,2,3], bpm: 98});
  const v = m.voices[0]!;
  writeAt(v, [0,1], [1,4], 60);
  Object.assign(v.events[0]!, {gate: 67});
  return p;
}

test("SM-41 conserva a duração de execução sem mudar o valor escrito e usa grupos de 7/8 nas duas mãos novas", async () => {
  const p = seven();
  const piano = addPart(p, profile("piano"));
  expect(piano.staves![0]!.measures[0]).toMatchObject({groups:[2,2,3],bpm:98});
  expect(piano.measures[0]).toMatchObject({groups:[2,2,3],bpm:98});
  const saved = await readProject(await writeProject(p));
  expect(saved).toEqual({status:"ok",project:p});
  expect(staffs(p.score)[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({duration:[1,4],gate:67});
});

test("SM-41 invalida agrupamentos divergentes e remove acentos incompatíveis ao mudar a fórmula", () => {
  const p = seven();
  const piano = addPart(p, profile("piano"));
  Object.assign(piano.measures[0]!, {groups:[3,2,2]});
  expect(() => parseProject(p)).toThrow(/grupos|agrupamento/i);
  const m = p.score.parts[0]!.measures[0]!;
  changeMeter(m, [4,4]);
  expect(m).not.toHaveProperty("groups");
  expect(m.bpm).toBe(98);
});

test("SM-41 rejeita acentuações ou durações de execução sem sentido musical", () => {
  const p = seven();
  const m = p.score.parts[0]!.measures[0]!;
  expect(parseProject(p)).toEqual(p);
  for (const groups of [[3,3],[0,7],[],[1.5,5.5]]) {
    Object.assign(m,{groups});
    expect(() => parseProject(p)).toThrow();
  }
  Object.assign(m,{groups:[2,2,3]});
  for (const gate of [0,-3,3.5,101]) {
    Object.assign(m.voices[0]!.events[0]!,{gate});
    expect(() => parseProject(p)).toThrow();
  }
});
