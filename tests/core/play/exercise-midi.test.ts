import { expect, test } from "vitest";
import { parseProject } from "../../../src/core/archive";
import { staffs } from "../../../src/core/model";
import { midiBytes } from "../../../src/core/play/midi";
import { audioPlan } from "../../../src/core/play/plan";
import { prepareStudy, pulses } from "../../../src/core/play/study";
import { ppq, timing } from "../../../src/core/play/timeline";
import { readMidi } from "../../../src/workers/import/midi";
import { example, messages } from "./sample";

function repeated() {
  const { p, measures } = example(4);
  p.layouts.breaks = [measures[0]!.id, measures[2]!.id];
  measures[1]!.bar = measures[3]!.bar = "repeatEnd";
  for (const staff of staffs(p.score)) {
    const pickup = staff.measures[2]!;
    pickup.pickup = [1, 4];
    for (const voice of pickup.voices) voice.events[0]!.duration = pickup.pickup;
  }
  return parseProject(p);
}

test("SM-20 · o condutor MIDI delimita os dois pulsos da pausa e o primeiro tempo após cada anacruse", () => {
  const p = repeated();
  const before = structuredClone(p);
  const data = midiBytes(p);
  const [conductor, part] = messages(data);
  expect(conductor!.filter(e => e.type === 88).map(e => [e.tick / ppq, ...e.data])).toEqual([
    [0, 4, 2, 24, 8], [16, 2, 2, 24, 8], [18, 4, 2, 24, 8],
    [19, 4, 2, 24, 8], [24, 4, 2, 24, 8],
  ]);
  const attacks = [0, 4, 8, 12, 18, 19, 23, 24];
  expect(part!.filter(e => e.status === 144).map(e => e.tick / ppq)).toEqual(attacks);
  const reopened = readMidi(data).project;
  const bars = reopened.score.parts[0]!.measures;
  expect(bars).toHaveLength(9);
  expect(bars[4]).toMatchObject({ meter: [2, 4], bpm: 120 });
  expect(bars[4]!.voices[0]!.events.every(e => e.kind === "rest")).toBe(true);
  expect(bars.flatMap((m, i) => m.pickup ? [i] : [])).toEqual([5, 7]);
  expect(audioPlan(reopened).seconds).toBeCloseTo(audioPlan(p).seconds, 8);
  expect(audioPlan(reopened).notes.map(n => n.start)).toEqual(audioPlan(p).notes.map(n => n.start));
  expect(p).toEqual(before);
});

test("a pausa MIDI não cria compasso, clique ou tempo forte no metrônomo de ensaio", () => {
  const p = repeated();
  const plan = prepareStudy(p, {});
  const pulsesAt = [...pulses(plan, { metronome: true }, 0)];
  expect(plan.bars.map(b => b.index)).toEqual([0, 1, 0, 1, 2, 3, 2, 3]);
  expect(timing(p).meters.map(m => m.meter)).toEqual([[4, 4]]);
  expect(pulsesAt.some(pulse => pulse.at >= 10 && pulse.at < 11)).toBe(false);
  expect(pulsesAt[16]).toEqual({ at: 11, strong: false });
  expect(pulsesAt[17]).toEqual({ at: 11.625, strong: true });
  const options = { startMeasure: 2, endMeasure: 3 };
  const [conductor] = messages(midiBytes(p, options));
  expect(conductor!.filter(e => e.type === 88).map(e => [e.tick / ppq, e.data[0]])).toEqual([[0, 4], [1, 4], [6, 4]]);
  expect(prepareStudy(p, options).bars[0]!.start).toBe(0);
});
