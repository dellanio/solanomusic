import { expect, test } from "vitest";
import { readProject, writeProject } from "../../../src/core/archive";
import { midiBytes } from "../../../src/core/play/midi";
import { performancePlan } from "../../../src/core/play/plan";
import { endingSpans, expandRoute } from "../../../src/core/play/route";
import { studyBars } from "../../../src/core/play/study";
import { ppq, timing } from "../../../src/core/play/timeline";
import { example, messages, signs } from "./sample";

test("a primeira casa atravessa três compassos e a segunda não se estende sem um sinal explícito", () => {
  const { p, measures: m } = example(6);
  signs(m[1]!, "volta1");
  m[3]!.bar = "repeatEnd";
  signs(m[4]!, "volta2");
  expect([...endingSpans(p.score)]).toEqual([
    [1, { number: 1, edge: "start" }], [2, { number: 1, edge: "middle" }],
    [3, { number: 1, edge: "end" }], [4, { number: 2, edge: "single" }],
  ]);
  expect(expandRoute(p.score)).toEqual([0, 1, 2, 3, 0, 4, 5]);
});

test("M10 · retorno sem caminho até a Coda bloqueia a execução ambígua e localiza a origem", () => {
  const { p, measures: m } = example(5);
  signs(m[0]!, "toCoda");
  signs(m[1]!, "segno");
  signs(m[3]!, "ds");
  signs(m[4]!, "coda");
  let issue: unknown;
  try { performancePlan(p, {}); } catch (e) { issue = e; }
  expect(issue).toMatchObject({ index: 0 });
  expect((issue as Error).message).toMatch(/Compasso 1.*Coda/i);
  expect(() => midiBytes(p)).toThrow(/Coda/);
  expect(studyBars(p, { linear: true }).map(b => b.index)).toEqual([0, 1, 2, 3, 4]);
});

test("identifica uma ordem ambígua de Fine e Coda no mesmo compasso", () => {
  const { p, measures: m } = example(3);
  signs(m[0]!, "fine", "toCoda");
  signs(m[2]!, "coda");
  expect(() => expandRoute(p.score)).toThrow(/compasso 1.*Fine.*Coda/i);
});

test("a unidade inicial pontuada alcança MIDI, metrônomo, áudio e arquivo sem mudar a fórmula", async () => {
  const { p, measures: m } = example(3);
  Object.assign(p.layouts, { bpm: 80, tempoUnit: [3, 8] });
  Object.assign(m[1]!, { bpm: 80, tempoUnit: [1, 2] });
  m[2]!.bpm = 120;
  const { tempos } = timing(p);
  expect(tempos).toEqual([{ at: 0, bpm: 120 }, { at: 4 * ppq, bpm: 160 }, { at: 8 * ppq, bpm: 120 }]);
  expect(studyBars(p, {}).map(b => b.end)).toEqual([2, 3.5, 5.5]);
  expect(performancePlan(p, {}).audio.seconds).toBeCloseTo(5.5);
  expect(messages(midiBytes(p))[0]!.filter(e => e.type === 81).map(e => e.data)).toEqual([
    [7, 161, 32], [5, 184, 216], [7, 161, 32],
  ]);
  expect(await readProject(await writeProject(p))).toEqual({ status: "ok", project: p });
});

test.each([[60, 120], [120, 60]])("a variação de %i até %i conserva o relógio entre o ensaio e o arquivo", (a, b) => {
  const { p, measures } = example(2);
  Object.assign(measures[0]!, { bpm: a, tempoTo: b });
  const { tempos } = timing(p);
  expect(tempos.length).toBeGreaterThan(8);
  expect(tempos[0]).toEqual({ at: 0, bpm: a });
  expect(tempos.at(-1)!.bpm).toBe(b);
  for (let i = 1; i < tempos.length; i++) {
    expect(tempos[i]!.at).toBeGreaterThan(tempos[i - 1]!.at);
    expect(Math.sign(tempos[i]!.bpm - tempos[i - 1]!.bpm)).toBe(Math.sign(b! - a!));
  }
  const seconds = 240 * Math.log(b! / a!) / (b! - a!);
  const plan = performancePlan(p, {});
  expect(plan.secondsAt(4 * ppq)).toBeCloseTo(seconds, 3);
  expect(studyBars(p, {})[1]!.start).toBeCloseTo(seconds, 3);
  expect(plan.audio.seconds).toBeCloseTo(seconds + 240 / b!, 3);
  const track = messages(midiBytes(p))[0]!.filter(e => e.type === 81);
  let midiSeconds = 0;
  track.forEach((e, i) => {
    const us = e.data[0]! * 65536 + e.data[1]! * 256 + e.data[2]!;
    midiSeconds += ((track[i + 1]?.tick ?? 8 * ppq) - e.tick) / ppq * us / 1e6;
  });
  expect(midiSeconds).toBeCloseTo(plan.audio.seconds, 4);
});

test("a segunda casa não herda a desaceleração exclusiva da primeira", () => {
  const { p, measures: m } = example(4);
  p.layouts.bpm = 120;
  Object.assign(m[1]!, { tempoTo: 60, bar: "repeatEnd" });
  signs(m[1]!, "volta1");
  signs(m[2]!, "volta2");
  const plan = performancePlan(p, {});
  expect(plan.bars.map(b => b.index)).toEqual([0, 1, 0, 2, 3]);
  expect(plan.audio.seconds).toBeCloseTo(8 + 4 * Math.log(2), 3);
});

test("a unidade e o alvo discordantes entre as mãos do piano geram aviso neste compasso", () => {
  const { p, part, measures } = example(2);
  Object.assign(measures[1]!, { bpm: 70, tempoUnit: [1, 4], tempoTo: 100 });
  const other = part.staves![0]!.measures[1]!;
  Object.assign(other, { bpm: 70, tempoUnit: [1, 2], tempoTo: 100 });
  expect(() => timing(p)).toThrow(/compasso 2.*andamento/i);
  Object.assign(other, { tempoUnit: [1, 4], tempoTo: 105 });
  expect(() => timing(p, 0, true)).toThrow(/compasso 2.*andamento/i);
});
