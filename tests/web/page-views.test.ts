import { afterEach, expect, test, vi } from "vitest";
import * as layout from "../../src/layout/part";
import { defaults } from "../../src/web/edit";
import { writePosition } from "../../src/web/revision";
import { createScore } from "../../src/web/music";
import { pageViews } from "../../src/web/pageViews";

afterEach(() => { vi.restoreAllMocks(); });

test("SM-58 · a edição de quatro colunas reutiliza a prova da revisão", () => {
  const score = createScore("Grade", ["flute", "clarinet"], 8);
  const proof = vi.spyOn(layout, "proofPlan");
  const screen = vi.spyOn(layout, "pagePlan");
  const views = pageViews(score);
  const rows = views.editor(4);
  expect(rows.flat()).toHaveLength(2);
  expect(views.proof()).toBe(rows);
  expect(views.proof()).toBe(rows);
  expect(proof).toHaveBeenCalledOnce();
  expect(screen).not.toHaveBeenCalled();
});

test.each([2, 3])("SM-58 · editar em %i colunas não antecipa a prova da próxima revisão", columns => {
  const score = createScore("Dueto", ["flute", "clarinet"], 6);
  const prior = pageViews(score).proof();
  const voiceId = score.score.parts[0]!.measures[0]!.voices[0]!.id;
  const { p } = writePosition(score, { voiceId, start: [0, 1], ids: [] }, defaults, 64);
  const proof = vi.spyOn(layout, "proofPlan");
  const screen = vi.spyOn(layout, "pagePlan");
  const views = pageViews(p);
  const rows = views.editor(columns);
  expect(rows.flat()).toHaveLength(6 / columns);
  expect(rows[0]![0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({ midi: 64 });
  expect(screen).toHaveBeenCalledOnce();
  expect(proof).not.toHaveBeenCalled();
  const printed = views.proof();
  expect(printed.flat()).toHaveLength(2);
  expect(printed[0]![0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({ midi: 64 });
  expect(prior[0]![0]!.measures[0]!.voices[0]!.events[0]!.kind).toBe("rest");
  expect(views.proof()).toBe(printed);
  expect(proof).toHaveBeenCalledOnce();
});

test("SM-58 · a grade de estudo e as pausas agrupadas só são calculadas ao pedir a prova", () => {
  const score = createScore("Estudo", ["flute", "clarinet"], 8);
  const clarinet = score.score.parts[1]!.id;
  layout.applyOverride(score, undefined, { studyParts: [clarinet] });
  layout.applyOverride(score, clarinet, { multiRest: true });
  const proof = vi.spyOn(layout, "proofPlan");
  const grade = pageViews(score);
  const part = pageViews(score, clarinet);
  expect(grade.editor(4)[0]![0]!.staves).toHaveLength(2);
  expect(part.editor(4).flat().flatMap(row => row.measures)).toHaveLength(8);
  expect(proof).not.toHaveBeenCalled();
  expect(grade.proof()[0]![0]!.staves.map(line => line.id)).toEqual([clarinet]);
  expect(part.proof()[0]![0]!.slots).toEqual([{ index: 0, length: 8 }]);
  expect(proof).toHaveBeenCalledTimes(2);
});
