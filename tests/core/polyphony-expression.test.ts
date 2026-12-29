import { expect, test } from "vitest";
import type { Project } from "../../src/core/archive";
import { timeline } from "../../src/core/play/timeline";
import { previewVoices } from "../../src/core/polyphony";
import { createScore, writeAt } from "../../src/web/music";

function setup() {
  const p = createScore("Intensidade e timbre", "flute", 3);
  const staff = p.score.parts[0]!;
  const range = {
    staffId: staff.id, voices: [1],
    from: {index:1, at:[0,1] as const}, to: {index:1, at:[1,1] as const},
  };
  const [a,b,c] = staff.measures;
  writeAt(b!.voices[1]!, [0,1], [1,4], 62);
  writeAt(c!.voices[0]!, [0,1], [1,4], 65);
  return { p, first:a!, middle:b!, preview: () => previewVoices(p,range,{kind:"merge",target:0}) };
}

function performance(p: Project) {
  return timeline(p).tracks[0]!.voices.flat().map(t => [t.midi,t.start,t.end,t.velocity,t.program]).sort();
}

test("SM-17 · expressão herdada de uma barra anterior não pode mudar ao fundir a nota", () => {
  for (const [left,right] of [["p","f"],["program:71","program:73"]] as const) {
    const { p, first, preview } = setup();
    first.voices[0]!.events[0]!.marks = [left];
    first.voices[1]!.events[0]!.marks = [right];
    const before = structuredClone(p);
    const expected = performance(p);
    const result = preview();
    expect(result.kind).toBe("blocked");
    if (result.kind !== "blocked") throw new Error("A prévia deveria detectar a diferença.");
    expect(result).not.toHaveProperty("project");
    expect(result.conflicts[0]).toMatchObject({
      index:1, at:[0,1], reason:expect.stringMatching(/dinâmica|programa|expressão/i),
    });
    expect(p).toEqual(before);
    first.voices[0]!.events[0]!.marks = [right];
    const compatible = preview();
    if (compatible.kind !== "merge") throw new Error("A mesma expressão não deve impedir a fusão.");
    expect(performance(compatible.project)).toEqual(performance(p));
    expect(performance(before)).toEqual(expected);
  }
});

test("SM-17 · uma mudança de dinâmica no trecho não pode alterar uma nota de fora da seleção", () => {
  const { p, middle, preview } = setup();
  middle.voices[1]!.events[0]!.marks = ["p"];
  const original = structuredClone(p);
  const result = preview();
  expect(result.kind).toBe("blocked");
  if (result.kind !== "blocked") throw new Error("A intensidade mudaria na barra seguinte.");
  expect(result.conflicts).toContainEqual(expect.objectContaining({index:2,voice:0,at:[0,1]}));
  expect(p).toEqual(original);
});
