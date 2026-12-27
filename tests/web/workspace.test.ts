import { test, expect } from "vitest";
import { parseProject } from "../../src/core/archive";
import {
  createScore,
  demo,
  writeAt,
  mark,
  changeMeter,
  duplicate,
  reorder,
  sections,
  paginate,
} from "../../src/web/music";

test("SM08 e SM09: 8 compassos, quatro vozes e tempo 3 independente da escala", () => {
  const score = createScore("Estudo", "flute");
  expect(score.layouts.bpm).toBe(96);
  const measures = score.score.parts[0]!.measures;
  expect(measures.length).toBe(8);
  const v = measures[0]!.voices[1]!;
  writeAt(v, [1, 2], [1, 4], 60);
  expect(v.events.map((e) => e.kind)).toEqual(["rest", "note", "rest"]);
  expect(() => writeAt(v, [0, 1], [1, 1], 62)).toThrow();
  expect(parseProject(score)).toEqual(score);
});
test("SM13: acentuar em lote, manter as outras notas e alternar dinâmica", () => {
  const sheet = demo();
  const ids = sheet.score.parts[0]!.measures[0]!.voices[0]!.events.slice(0, 4).map((e) => e.id);
  for (const m of ["accent", "f", "pp"]) mark(sheet, ids, m);
  expect(
    sheet.score.parts[0]!.measures[0]!.voices[0]!.events.slice(0, 4).every(
      (e) => e.marks?.join() === "accent,pp",
    ),
  ).toBe(true);
});
test("mudança de compasso evita apagar notas", () => {
  const m = demo().score.parts[0]!.measures[0]!;
  expect(() => changeMeter(m, [2, 4])).toThrow();
});
test("SM20 e SM21: quatro trechos curtos cabem, o próximo longo inicia outra folha", () => {
  const p = createScore("Aula", "flute", 2);
  for (let i = 0; i < 3; i++) duplicate(p, 0);
  const id = sections(p)[3]![0]!.id;
  reorder(p, 3, 0);
  expect(sections(p)[0]![0]!.id).toBe(id);
  expect(parseProject(p)).toEqual(p);
  expect(paginate(p, 4)).toHaveLength(1);
  duplicate(p, 0);
  expect(paginate(p, 4)).toHaveLength(2);
});
