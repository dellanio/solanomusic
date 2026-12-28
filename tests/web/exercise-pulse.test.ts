import { expect, test } from "vitest";
import { pulseAt } from "../../src/web/ensemble/Pulse";
import { createScore } from "../../src/web/music";

test("SM-20 · o formulário de andamento retoma a unidade inicial a cada exercício", () => {
  const p = createScore("Controle", "piano", 5);
  const main = p.score.parts[0]!.measures;
  const bass = p.score.parts[0]!.staves![0]!.measures;
  Object.assign(p.layouts, { bpm: 80, tempoUnit: [3, 8], breaks: [main[0]!.id, main[2]!.id] });
  Object.assign(bass[0]!, { bpm: 70, tempoUnit: [1, 2], tempoTo: 45 });
  Object.assign(main[3]!, { bpm: 100, tempoTo: 140 });
  expect(pulseAt(p, 1)).toMatchObject({ bpm: 45, unit: [1, 2], from: 0 });
  expect(pulseAt(p, 2)).toMatchObject({ bpm: 80, unit: [3, 8], from: -1, target: undefined });
  expect(pulseAt(p, 3)).toMatchObject({ bpm: 100, unit: [1, 4], from: 3, target: 140 });
  expect(pulseAt(p, 4)).toMatchObject({ bpm: 140, unit: [1, 4], from: 3, target: undefined });
});

test("o andamento continua na mudança de página de uma partitura comum", () => {
  const p = createScore("Controle", "clarinet", 3);
  const m = p.score.parts[0]!.measures;
  p.layouts.breaks = [];
  p.layouts.overrides = [{ pageBreaks: [m[1]!.id], systemBreaks: [m[2]!.id] }];
  Object.assign(m[0]!, { bpm: 66, tempoUnit: [1, 8], tempoTo: 90 });
  expect(pulseAt(p, 2)).toMatchObject({ bpm: 90, unit: [1, 8], from: 0 });
});
