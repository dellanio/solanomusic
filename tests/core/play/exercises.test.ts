import { expect, test } from "vitest";
import { midiBytes } from "../../../src/core/play/midi";
import { audioPlan, performancePlan } from "../../../src/core/play/plan";
import { prepareStudy, pulses, studyBars } from "../../../src/core/play/study";
import { ppq, timing } from "../../../src/core/play/timeline";
import { demo } from "../../../src/web/music";
import { example, messages, signs } from "./sample";

function sheet(count = 4) {
  const item = example(count);
  const { p, measures } = item;
  p.layouts.bpm = 96;
  p.layouts.breaks = [measures[0]!.id, measures[2]!.id];
  return item;
}

test("SM-20 · a demonstração antiga de três exercícios tem duas pausas e cada bloco começa no zero local", () => {
  const p = demo();
  const original = structuredClone(p);
  const time = timing(p);
  expect(time).toMatchObject({ gaps: [
    { at: 16 * ppq, end: 18 * ppq },
    { at: 34 * ppq, end: 36 * ppq },
  ] });
  for (let i = 0; i < time.bars.length; i++) {
    expect(time.bars[i]).toMatchObject({ block: Math.floor(i / 4), localTick: (i % 4) * 4 * ppq });
  }
  const bars = studyBars(p, {});
  expect([bars[0]!.start, bars[4]!.start, bars[8]!.start]).toEqual([0, 11, 22]);
  expect(audioPlan(p).seconds).toBe(32);
  expect(p).toEqual(original);
});

test("SM-20 · MIDI tipo 1 mantém um segundo entre exercícios com andamento e unidade independentes", () => {
  const { p, measures: m } = sheet();
  Object.assign(m[0]!, { bpm: 60, tempoUnit: [3, 8] });
  Object.assign(m[1]!, { bpm: 60, tempoTo: 80 });
  const { audio, bars, secondsAt } = performancePlan(p, {});
  expect(bars.map(b => b.bpm)).toEqual([90, 60, 96, 96]);
  expect(secondsAt(bars[2]!.at) - secondsAt(bars[1]!.end)).toBeCloseTo(1, 10);
  const [conductor, part] = messages(midiBytes(p));
  const events = conductor!.filter(e => e.type === 81);
  expect(events.slice(-2).map(e => [e.tick, ...e.data])).toEqual([
    [8 * ppq, 7, 161, 32], [10 * ppq, 9, 137, 104],
  ]);
  expect(part!.filter(e => e.status === 144).map(e => e.tick)).toEqual([0, 4 * ppq, 10 * ppq, 14 * ppq]);
  const total = events.reduce((seconds, e, i) => {
    const us = e.data[0]! * 65536 + e.data[1]! * 256 + e.data[2]!;
    return seconds + us * ((events[i + 1]?.tick ?? conductor!.at(-1)!.tick) - e.tick) / ppq / 1e6;
  }, 0);
  expect(total).toBeCloseTo(audio.seconds, 4);
});

test("a última ligação, o programa e a dinâmica do exercício ficam dentro do próprio trecho", () => {
  const { p, measures: m } = sheet();
  signs(m[1]!, "tie", "program:72", "ff");
  Object.assign(m[2]!.voices[0]!.events[0]!, { midi: 61 });
  const plan = audioPlan(p);
  expect(plan.notes.map(n => [n.midi, n.start, n.end, n.program, n.velocity])).toEqual([
    [60, 0, 2.5, 0, 77], [61, 2.5, 5, 72, 105], [61, 6, 8.5, 0, 77], [63, 8.5, 11, 0, 77],
  ]);
  expect(audioPlan(p, { startMeasure: 3 }).notes[0]).toMatchObject({ start: 0, program: 0, velocity: 77 });
});

test.each([50, 200])("o estudo a %i por cento mantém um segundo real de silêncio e recoloca o clique no ataque", speed => {
  const { p } = sheet();
  const options = { speed, metronome: true };
  const heard = prepareStudy(p, options);
  const next = 500 / speed + 1;
  expect(heard.bars[2]!.start).toBe(next);
  expect(studyBars(p, options)[2]!.start).toBe(next);
  expect(heard.seconds).toBe(1000 / speed + 1);
  expect(heard.notes[2]!.start).toBe(next);
  const clicks = [...pulses(heard, options, 0)];
  expect(clicks.filter(c => c.at >= next - 1 && c.at < next)).toEqual([]);
  expect(clicks[8]).toEqual({ at: next, strong: true });
});

test("o ritornelo sem início explícito só volta ao início do próprio exercício", () => {
  const { p, measures: m } = sheet();
  m[3]!.bar = "repeatEnd";
  const options = { startMeasure: 2, endMeasure: 3 };
  expect(timing(p).bars.map(b => b.index)).toEqual([0, 1, 2, 3, 2, 3]);
  expect(studyBars(p, options).map(b => b.index)).toEqual([2, 3, 2, 3]);
  expect(audioPlan(p, options).seconds).toBe(10);
  const part = messages(midiBytes(p, options))[1]!;
  expect(part.filter(e => e.status === 144).map(e => e.tick)).toEqual([0, 4 * ppq, 8 * ppq, 12 * ppq]);
  expect(audioPlan(p, { ...options, linear: true }).seconds).toBe(5);
});

test("saltos não atravessam exercícios e um trecho independente abre mesmo que falte um destino em outro", () => {
  const { p, measures: m } = sheet(5);
  signs(m[0]!, "segno");
  signs(m[3]!, "ds");
  expect(() => midiBytes(p)).toThrow(/Compasso 4.*Segno/);
  expect(audioPlan(p, { startMeasure: 0, endMeasure: 1 }).seconds).toBe(5);
  expect(audioPlan(p, { linear: true }).seconds).toBe(13.5);
  delete m[0]!.voices[0]!.events[0]!.marks;
  delete m[3]!.voices[0]!.events[0]!.marks;
  signs(m[1]!, "toCoda");
  signs(m[4]!, "coda");
  expect(() => audioPlan(p)).toThrow(/Compasso 2.*Coda/);
  expect(audioPlan(p, { startMeasure: 2, endMeasure: 4 }).seconds).toBe(7.5);
});

test("uma quebra visual de página ou sistema não afeta o pulso nem a ligação de uma obra comum", () => {
  const { p, measures: m } = sheet();
  p.layouts.breaks = [];
  p.layouts.overrides = [{ pageBreaks: [m[1]!.id], systemBreaks: [m[2]!.id] }];
  signs(m[1]!, "tie");
  Object.assign(m[2]!.voices[0]!.events[0]!, { midi: 61 });
  expect(audioPlan(p).notes.map(n => [n.start, n.end])).toEqual([[0, 2.5], [2.5, 7.5], [7.5, 10]]);
});
