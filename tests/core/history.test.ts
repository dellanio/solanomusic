import { expect, test } from "vitest";
import fixture from "../fixtures/empty-44.json";
import { parseScore } from "../../src/core/model";
import { begin, apply, undo, redo } from "../../src/core/history";

const score = parseScore(fixture);
const note = { id: "n1", voiceId: "v2", start: [1, 2], duration: [1, 4], midi: 60 } as const;

test("SM-04: um desfazer restaura o original e refazer não duplica o ataque", () => {
  const after = apply(begin(score), "op1", note);
  const before = undo(after, "op1");
  expect(before.present).toEqual(fixture);
  const restored = redo(before, "op1");
  expect(restored.present).toEqual(after.present);
  const events = restored.present.parts[0]!.measures[0]!.voices[1]!.events;
  expect(events.filter(e => e.kind === "note").map(e => e.id)).toEqual(["n1"]);
  expect(() => redo(restored, "op1")).toThrow();
});

test("exige a operação mais recente e descarta o futuro ao ramificar", () => {
  const first = apply(begin(score), "op1", note);
  const second = apply(first, "op2", { ...note, id: "n2", start: [0, 1] });
  expect(() => undo(second, "op1")).toThrow();
  expect(() => apply(first, "op1", { ...note, id: "n2", start: [0, 1] })).toThrow();
  const branch = apply(undo(second, "op2"), "op3", { ...note, id: "n3", start: [3, 4] });
  expect(() => redo(branch, "op2")).toThrow();
  expect(undo(undo(branch, "op3"), "op1").present).toEqual(score);
});
