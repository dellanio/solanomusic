import { expect, test } from "vitest";
import { collectAttacks, connect, invalidTies } from "../../src/core/ties";
import type { MusicEvent } from "../../src/core/model";

const note: MusicEvent = { id: "a", kind: "note", midi: 60, start: [0, 1], duration: [1, 4] };
const next = { ...note, id: "b" };

test("M04: prolongamento entre compassos sustenta, expressão rearticula", () => {
  const tied = connect(note, next, "tie");
  expect(collectAttacks([tied, next])).toEqual([{ id: "a", midi: 60, start: [0, 1], duration: [1, 2] }]);
  const slur = connect(tied, next, "slur");
  expect(collectAttacks([slur, next])).toHaveLength(2);
  expect(collectAttacks([slur, next])[1]!.start).toEqual([1, 4]);
  expect(note.marks).toBeUndefined();
});

test("sinaliza uma ponta órfã e impede prolongar alturas diferentes", () => {
  const tied = connect(note, next, "tie");
  const rest: MusicEvent = { id: "r", kind: "rest", hidden: false, start: [0, 1], duration: [1, 8] };
  expect(invalidTies([tied])).toEqual(["a"]);
  expect(invalidTies([tied, rest, next])).toEqual(["a"]);
  expect(invalidTies([tied, next])).toEqual([]);
  expect(() => connect(note, { ...next, midi: 62 }, "tie")).toThrow();
  expect(() => connect(note, rest, "slur")).toThrow();
  expect(collectAttacks([tied, rest, next])[1]!.start).toEqual([3, 8]);
});

test("em acordes, somente alturas comuns prolongam nas ligações sucessivas", () => {
  const first = { ...note, extra: [64, 67], marks: ["tie"] };
  const second = { ...next, extra: [64, 69], marks: ["tie"] };
  const third = { ...next, id: "c", midi: 64 };
  expect(collectAttacks([first, second, third]).map((a) => [a.midi, a.duration])).toEqual([
    [60, [1, 2]],
    [64, [3, 4]],
    [67, [1, 4]],
    [69, [1, 4]],
  ]);
});
