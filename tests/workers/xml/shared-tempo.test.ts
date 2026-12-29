import { expect, test } from "vitest";
import { timing } from "../../../src/core/play/timeline";
import { createScore } from "../../../src/web/music";
import { writeXml } from "../../../src/workers/export/xml";
import { readXml } from "../../../src/workers/import/xml";

test.each(["musicxml", "mxl"] as const)("SM-46 · a curva de %s herda valor e unidade de outra parte", format => {
  const p = createScore("Relógio comum", ["clarinet", "piano"], 3);
  const [winds, keys] = p.score.parts;
  Object.assign(winds!.measures[1]!, { bpm: 60, tempoUnit: [1, 2] });
  keys!.measures[2]!.tempoTo = 40;
  const { project } = readXml(writeXml(p, format).bytes);
  expect(project.score.parts[1]!.measures[2]).toMatchObject({ bpm: 60, tempoUnit: [1, 2], tempoTo: 40 });
  expect(timing(project).tempos).toEqual(timing(p).tempos);
});

test("SM-20 · na folha corrida só a pausa é perdida ao reiniciar o andamento do exercício", () => {
  const p = createScore("Recomeçar", "clarinet", 3);
  Object.assign(p.layouts, { bpm: 80, tempoUnit: [3, 8] });
  const bars = p.score.parts[0]!.measures;
  Object.assign(bars[1]!, { bpm: 60, tempoUnit: [1, 2], tempoTo: 40 });
  p.layouts.breaks.push(bars[2]!.id);
  const { bytes, warnings } = writeXml(p);
  const { project } = readXml(bytes);
  expect(warnings.join(" ")).toMatch(/exercício.*pausa/i);
  expect(project.score.parts[0]!.measures[2]).toMatchObject({ bpm: 80, tempoUnit: [3, 8] });
  expect(timing(project).tempos.at(-1)?.bpm).toBe(120);
});
