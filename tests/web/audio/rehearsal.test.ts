import { expect, test } from "vitest";
import { readRehearsal } from "../../../src/web/ensemble/Mixer";
import { reference } from "../../workers/audio/sample";

function example() {
  const p = reference(4);
  const data = new FormData();
  for (const name of ["light", "range", "loop", "countIn", "metronome", "guide", "follow"]) data.set(name, "on");
  data.set("speed", "137");
  data.set("from", "2");
  data.set("to", "4");
  return { p, data };
}

test("o ensaio lê A e B inclusivos da tela e mantém a preferência de estudo fora da obra", () => {
  const { p, data } = example();
  const before = structuredClone(p);
  expect(readRehearsal(p, data)).toMatchObject({
    speed: 137, light: true, countIn: true, metronome: true, follow: true, loop: true, guide: true,
    range: { from: 1, to: 3 },
  });
  expect(p).toEqual(before);
});

test("uma seleção invertida ou fora da obra não começa em outro ponto", () => {
  const { p, data } = example();
  for (const value of ["1", "5", "2.5", ""]) {
    data.set("to", value);
    expect(() => readRehearsal(p, data)).toThrow(/compasso|trecho/i);
  }
});
