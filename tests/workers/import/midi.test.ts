import { expect, test } from "vitest";
import { readMidi } from "../../../src/workers/import/midi";
import { midiSample } from "./midi-sample";

const tempo120 = [0, 255, 81, 3, 7, 161, 32];
const tempo100 = [0, 255, 81, 3, 9, 39, 192];
const meter = (beats: number) => [0, 255, 88, 4, beats, 2, 24, 8];

test.each([0, 1] as const)("SM-48 · SMF %i mantém os pulsos da tercina e distingue o fim da pausa", type => {
  for (const tail of [0, 1, 32]) {
    const bytes = midiSample(type, tempo120, tail);
    const original = bytes.slice();
    const input = readMidi(bytes, 12);
    expect(input.version).toBe(String(type));
    expect(input.tracks).toHaveLength(type + 1);
    expect(input.tracks.at(-1)).toMatchObject({ channels: [1], notes: 3 });
    expect(input.alternatives.find(a => a.grid === 12)).toMatchObject({ changed: 0, errorTicks: 0 });
    expect(input.alternatives.find(a => a.grid === 16)?.changed).toBeGreaterThan(0);
    const events = input.project.score.parts[0]!.measures[0]!.voices[0]!.events;
    expect(events.slice(0, 3).map(e => e.start)).toEqual([[0, 1], [1, 12], [1, 6]]);
    expect(events[0]!.tuplet).toBeTruthy();
    expect(input.report.warnings.some(w => /pausa final/i.test(w))).toBe(tail === 1);
    expect(bytes).toEqual(original);
  }
});

test.each([0, 1] as const)("SM-48 · SMF %i indica qual andamento e fórmula prevaleceram no mesmo pulso", type => {
  const repeated = [...tempo120, ...meter(4), ...tempo120, ...meter(4)];
  const stable = readMidi(midiSample(type, repeated), 12);
  expect(stable.report.warnings.join(" ")).not.toMatch(/conflit/i);
  const input = readMidi(midiSample(type, [...repeated, ...tempo100, ...meter(3)]), 12);
  expect(input.project.layouts.bpm).toBe(100);
  expect(input.project.score.parts[0]!.measures[0]!.meter).toEqual([3, 4]);
  const warnings = input.report.warnings.join(" ");
  expect(warnings).toMatch(/c\. 1.*andamento.*100/i);
  expect(warnings).toMatch(/c\. 1.*fórmula.*3\/4/i);
});

test("SM-43 · SMF aceita 256 faixas e distingue excesso de faixa incompleta sem mudar o original", () => {
  const regular = midiSample(1);
  const empty = [77, 84, 114, 107, 0, 0, 0, 4, 0, 255, 47, 0];
  const bytes = Uint8Array.from([...regular, ...Array.from({ length: 254 }, () => empty).flat()]);
  bytes.set([1, 0], 10);
  expect(readMidi(bytes, 12).tracks).toHaveLength(256);
  const over = Uint8Array.from([...bytes, ...empty]);
  over.set([1, 1], 10);
  const original = over.slice();
  expect(() => readMidi(over)).toThrow(expect.objectContaining({ status: 413 }));
  expect(over).toEqual(original);
  expect(() => readMidi(bytes.slice(0, -1))).toThrow(expect.objectContaining({ status: 422 }));
});
