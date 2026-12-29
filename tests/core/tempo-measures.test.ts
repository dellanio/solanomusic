import { expect, test } from "vitest";
import { previewMeasures } from "../../src/core/measures";
import { previewRegion } from "../../src/core/selection/region";
import { example, signs } from "./play/sample";

test("a divisão e a união não devem deslocar o alvo da variação de andamento", () => {
  const { p, measures } = example(3);
  Object.assign(measures[1]!, { bpm: 80, tempoUnit: [3, 8], tempoTo: 60 });
  expect(() => previewMeasures(p, 1, { kind: "split", at: [1, 2] })).toThrow(/variação|andamento/i);
  expect(() => previewMeasures(p, 1, { kind: "join" })).toThrow(/variação|andamento/i);
  expect(() => previewMeasures(p, 0, { kind: "join" })).toThrow(/variação|andamento/i);
  expect(() => previewMeasures(p, 1, { kind: "signature", bpm: null })).toThrow(/variação|andamento/i);
});

test("o andamento da anacruse inserida preserva a unidade e a variação original começa no compasso cheio", () => {
  const { p, measures } = example(3);
  Object.assign(measures[0]!, { bpm: 80, tempoUnit: [3, 8], tempoTo: 60 });
  const result = previewMeasures(p, 0, { kind: "pickup", mode: "insert", length: [1, 8] });
  const bars = result.project.score.parts[0]!.measures;
  expect(bars[0]).toMatchObject({ bpm: 80, tempoUnit: [3, 8], pickup: [1, 8] });
  expect(bars[0]).not.toHaveProperty("tempoTo");
  expect(bars[1]).toMatchObject({ bpm: 80, tempoUnit: [3, 8], tempoTo: 60 });
});

test("retirar o andamento de coluna também remove sua unidade órfã", () => {
  const { p, measures } = example(2);
  Object.assign(measures[1]!, { bpm: 80, tempoUnit: [3, 8] });
  const { project } = previewMeasures(p, 1, { kind: "signature", bpm: null });
  const bar = project.score.parts[0]!.measures[1]!;
  expect(bar).not.toHaveProperty("tempoUnit");
  expect(bar).not.toHaveProperty("bpm");
});

test("editar por região não transforma a casa numerada em articulação nem a apaga", () => {
  const { p, measures, part } = example(3);
  measures[1]!.bar = "repeatEnd";
  signs(measures[1]!, "volta1", "accent");
  signs(measures[2]!, "volta2");
  const area = { staffId: part.id, voice: 0, from: { index: 1, at: [0, 1] }, to: { index: 1, at: [1, 1] } } as const;
  expect(() => previewRegion(p, area, { kind: "erase" })).toThrow(/salto|casa/i);
  const result = previewRegion(p, area, {
    kind: "copy", layers: ["articulations"], target: { staffId: part.id, voice: 0, index: 0, at: [0, 1] },
  });
  expect(result.project.score.parts[0]!.measures[0]!.voices[0]!.events[0]!.marks).toEqual(["accent"]);
});
