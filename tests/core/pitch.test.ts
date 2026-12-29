import { expect, test } from "vitest";
import fixture from "../fixtures/ensemble.json";
import { displayPitch, toWritten } from "../../src/core/pitch";

test("M08: Dó4 real é Ré4 escrito para clarinete em Si bemol", () => {
  const clarinet = fixture.instruments[0]!;
  const note = fixture.score.parts[0]!.measures[0]!.voices[0]!.events[0]!;
  expect(toWritten(note.midi, clarinet)).toBe(62);
  expect(displayPitch(note.midi, clarinet, "written")).toBe("Ré4");
  expect(displayPitch(note.midi, clarinet, "concert")).toBe("Dó4");
  expect(displayPitch(note.midi, clarinet, "written")).toBe("Ré4");
  expect(note.midi).toBe(60);
  expect(fixture.score.revision).toBe(18);
});

test("o sax alto transpõe uma sexta maior e a flauta preserva a altura", () => {
  expect(displayPitch(60, fixture.instruments[1]!, "written")).toBe("Lá4");
  expect(toWritten(60, fixture.instruments[2]!)).toBe(60);
  expect(() => toWritten(128, fixture.instruments[0]!)).toThrow();
});
