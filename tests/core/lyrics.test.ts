import { expect, test } from "vitest";
import ensemble from "../fixtures/ensemble.json";
import { addLyrics, assignLyrics } from "../../src/core/lyrics";
import { parseScore, type Voice } from "../../src/core/model";
import { readProject, writeProject } from "../../src/core/archive";

const voice: Voice = {
  id: "cantor",
  events: [
    { id: "a", kind: "note", midi: 60, start: [0, 1], duration: [1, 4] },
    { id: "r", kind: "rest", hidden: false, start: [1, 4], duration: [1, 4] },
    { id: "b", kind: "note", midi: 60, start: [1, 2], duration: [1, 4] },
    { id: "c", kind: "note", midi: 60, start: [3, 4], duration: [1, 4] },
  ],
};

test("M11: duas estrofes com hífen e melisma pulam a pausa e mantêm acentos", async () => {
  const score = parseScore(ensemble.score);
  score.parts[4]!.measures[0]!.voices = [voice];
  const verse1 = addLyrics(score, "cantor", "a", 1, "Céu_ lá");
  const verse2 = addLyrics(verse1, "cantor", "a", 2, "Man-hã _");
  const changed = verse2.parts[4]!.measures[0]!.voices[0]!;
  expect(changed.events.map((e) => (e.kind === "note" ? e.lyrics : null))).toEqual([
    ["Céu", "Man-"],
    null,
    ["_", "hã"],
    ["lá", "_"],
  ]);
  expect(changed.events.map((e) => e.id)).toEqual(["a", "r", "b", "c"]);
  expect(verse2.parts[3]).toEqual(score.parts[3]);
  const project = { ...ensemble, score: verse2, layouts: { view: "written", breaks: ["m4"] } };
  expect(await readProject(await writeProject(project))).toEqual({ status: "ok", project });
});

test("segue a mesma voz no compasso seguinte, a partir da seleção", () => {
  const score = parseScore(ensemble.score);
  const measures = score.parts[4]!.measures;
  measures[0]!.voices = [voice];
  measures.push({
    id: "seguinte",
    meter: [4, 4],
    voices: [
      {
        id: "seguinteVoz",
        events: [{ id: "d", kind: "note", start: [0, 1], duration: [1, 1], midi: 60 }],
      },
    ],
  });
  const changed = addLyrics(score, "cantor", "b", 1, "Só o som").parts[4]!.measures;
  expect(changed[1]!.voices[0]!.events[0]).toMatchObject({ lyric: "som" });
  expect(changed[0]!.voices[0]!.events[0]).not.toHaveProperty("lyric");
});

test("recusa excedentes e estrofes inválidas sem perda silenciosa", () => {
  expect(() => assignLyrics(voice, 1, "Há mais de três")).toThrow(/exced/);
  expect(() => assignLyrics(voice, 0, "Lá")).toThrow();
  expect(() => assignLyrics(voice, 17, "Lá")).toThrow();
  expect(voice.events[0]).not.toHaveProperty("lyric");
});
