import { expect, test } from "vitest";
import empty from "../fixtures/empty-44.json";
import { insert } from "../../src/core/insert";
import { parseScore } from "../../src/core/model";
import { addPickup, setPickup } from "../../src/core/pickup";

const score = parseScore(empty);
const filled = insert(score, { id: "fixed", voiceId: "v1", start: [1, 2], duration: [1, 4], midi: 60 });

test("M02: antepõe 1/16 a uma obra escrita sem mudar a fórmula ou os compassos originais", () => {
  const result = addPickup(filled, [1, 16]);
  const [first, second] = result.parts[0]!.measures;
  expect(first!.meter).toEqual([4, 4]);
  expect(first!.pickup).toEqual([1, 16]);
  expect(first!.voices.map((v) => v.events[0]!.duration)).toEqual([
    [1, 16],
    [1, 16],
  ]);
  expect(second).toEqual(filled.parts[0]!.measures[0]);
  const note = { id: "pickup", voiceId: first!.voices[0]!.id, start: [0, 1], midi: 67 } as const;
  expect(() => insert(result, { ...note, duration: [1, 8] })).toThrow();
  expect(parseScore(insert(result, { ...note, duration: [1, 16] }))).toBeDefined();
  expect(() => addPickup(result, [1, 8])).toThrow();
});

test("converte e restaura o primeiro compasso sem descartar uma nota", () => {
  const partial = setPickup(score, [2, 32]);
  expect(partial.parts[0]!.measures[0]!.pickup).toEqual([1, 16]);
  const edited = insert(partial, { id: "n1", voiceId: "v1", start: [0, 1], midi: 65, duration: [1, 16] });
  const restored = setPickup(edited, null);
  const first = restored.parts[0]!.measures[0]!;
  expect(first.pickup).toBeUndefined();
  expect(first.voices[0]!.events[0]!.id).toBe("n1");
  expect(first.voices[0]!.events[1]!.duration).toEqual([15, 16]);
  expect(parseScore(restored)).toEqual(restored);
});

test("bloqueia excesso, duração zero e anacruse que ocupa um compasso inteiro", () => {
  expect(() => setPickup(filled, [1, 16])).toThrow(/excede/);
  expect(() => setPickup(score, [0, 16])).toThrow();
  expect(() => addPickup(score, [4, 4])).toThrow();
  expect(filled.parts[0]!.measures).toHaveLength(1);
  expect(score).toEqual(empty);
});
