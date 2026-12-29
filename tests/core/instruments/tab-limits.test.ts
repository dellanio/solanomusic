import { expect, test } from "vitest";
import { profile } from "../../../src/core/instruments/profile";
import { retune } from "../../../src/core/instruments/tab";

test("M07 o limite físico volta a acompanhar a corda após alcançar o teto MIDI", () => {
  const instrument = profile("guitar");
  const initial = structuredClone(instrument);
  retune(instrument, [], 1, 116, "position");
  expect(instrument).toMatchObject({ high: 127, absoluteHigh: 127 });
  retune(instrument, [], 1, 64, "position");
  expect(instrument).toEqual(initial);
});

test("M07 mantém a extensão pessoal durante uma troca de afinação", () => {
  const instrument = { ...profile("guitar"), low: 45, high: 72 };
  retune(instrument, [], 6, 38, "pitch");
  expect(instrument).toMatchObject({ low: 45, high: 72 });
});
