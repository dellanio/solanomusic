import { test, expect } from "vitest";
import { readProject, writeProject } from "../../src/core/archive";
import f from "../fixtures/ensemble.json";

test("round trip de sinais, texto, instrumento e andamento do editor", async () => {
  const part = f.score.parts[0]!;
  const measure = part.measures[0]!;
  const voice = measure.voices[0]!;
  const event = { ...voice.events[0], marks: ["trill", "ff"], extra: [64], lyrics: ["Lá", "Sol"] };
  const project = {
    ...f,
    layouts: { ...f.layouts, bpm: 110 },
    score: {
      ...f.score,
      parts: [
        {
          ...part,
          measures: [{ ...measure, key: "D", bar: "end", voices: [{ ...voice, events: [event] }] }],
        },
      ],
    },
  };
  expect(await readProject(await writeProject(project))).toEqual({ status: "ok", project });
});
