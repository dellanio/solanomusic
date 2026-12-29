import { expect, test } from "vitest";
import empty from "../fixtures/empty-44.json";
import { parseScore } from "../../src/core/model";
import { insert } from "../../src/core/insert";
import { copyRegion, makeTriplet } from "../../src/core/region";
import { sum } from "../../src/core/time";

const base = insert(parseScore(empty), {
  voiceId: "v1",
  id: "one",
  start: [1, 4],
  duration: [1, 4],
  midi: 62,
});

test("M05: copia a tercina inteira no segundo tempo de outra voz", () => {
  const score = makeTriplet(base, "one");
  const notes = score.parts[0]!.measures[0]!.voices[0]!.events.slice(1, 4);
  expect(notes.map((n) => n.duration)).toEqual([
    [1, 12],
    [1, 12],
    [1, 12],
  ]);
  expect(notes.map((n) => n.start)).toEqual([
    [1, 4],
    [1, 3],
    [5, 12],
  ]);
  expect(notes[0]!.id).toBe("one");
  const copied = copyRegion(
    score,
    notes.map((n) => n.id),
    { voiceId: "v2", start: [1, 4] },
  );
  const voices = copied.parts[0]!.measures[0]!.voices;
  const pasted = voices[1]!.events.slice(1, 4);
  expect(voices[0]).toEqual(score.parts[0]!.measures[0]!.voices[0]);
  expect(sum(pasted.map((n) => n.duration))).toEqual([1, 4]);
  expect(pasted.map((n) => n.kind === "note" && n.midi)).toEqual([62, 62, 62]);
  expect(pasted[0]!.tuplet).toBeTruthy();
  expect(new Set(pasted.map((n) => n.tuplet)).size).toBe(1);
  expect(pasted[0]!.tuplet).not.toBe(notes[0]!.tuplet);
  expect(parseScore(copied)).toEqual(copied);
});

test("impede recortes de grupos, grupos aninhados e substituição implícita", () => {
  const score = makeTriplet(base, "one");
  expect(() => copyRegion(score, ["one"], { voiceId: "v2", start: [0, 1] })).toThrow(/tercina/);
  expect(() => makeTriplet(score, "one")).toThrow(/tercina/);
  expect(() => copyRegion(base, ["one"], { voiceId: "v1", start: [1, 4] })).toThrow(/ocupad/);
  expect(() => copyRegion(base, ["one"], { voiceId: "v2", start: [7, 8] })).toThrow(/compasso/);
});

test("a divisão mantém letra e cifra na primeira nota, sem repetir o texto", () => {
  const original = structuredClone(base);
  const source = original.parts[0]!.measures[0]!.voices[0]!.events[1]!;
  if (source.kind !== "note") throw new Error("Nota de teste ausente.");
  source.chord = "Dm";
  source.lyric = "la";
  const triplet = makeTriplet(original, source.id);
  const notes = triplet.parts[0]!.measures[0]!.voices[0]!.events.slice(1, 4);
  expect(notes.map((n) => n.kind === "note" && n.lyric)).toEqual(["la", undefined, undefined]);
  expect(notes.map((n) => n.kind === "note" && n.chord)).toEqual(["Dm", undefined, undefined]);
});
