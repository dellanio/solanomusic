import { expect, test } from "vitest";
import { parseProject } from "../../src/core/archive";
import { materializeBlocks } from "../../src/core/exercises";
import { staffs } from "../../src/core/model";
import { previewTransposition, transposeMusic, transposeReference } from "../../src/core/transposition";
import { pagePlan } from "../../src/layout/part";
import { createScore, writeAt } from "../../src/web/music";

test("avisos de ligadura e alcance MIDI identificam a referência impressa", () => {
  const p = createScore("Referência", ["flute"], 2);
  const bars = p.score.parts[0]!.measures;
  for (const bar of bars) writeAt(bar.voices[0]!, [0, 1], [1, 1], 127);
  bars[0]!.startNumber = 40;
  bars[0]!.voices[0]!.events[0]!.marks = ["tie"];
  const before = structuredClone(p);
  expect(() => previewTransposition(p, { start: 1, semitones: -2 }))
    .toThrow(/compassos 40 \(posição 1\) e 41 \(posição 2\)/);
  expect(() => transposeMusic(p, { semitones: 2 }))
    .toThrow(/compasso 40 \(posição 1\).*MIDI/);
  expect(p).toEqual(before);
});

function sheet(named = false) {
  const p = createScore("Tonalidades da turma", ["kit", "piano", "clarinet"], 4);
  p.layouts.view = "concert";
  p.layouts.breaks.push(p.score.parts[0]!.measures[2]!.id);
  if (named) materializeBlocks(p)[1]!.title = "Nova leitura";
  for (const line of staffs(p.score).slice(1)) {
    line.measures[0]!.key = "Gm";
    for (const bar of line.measures) {
      const voice = bar.voices[0]!;
      writeAt(voice, [0,1], [1,1], 60);
      Object.assign(voice.events[0]!, { chord: "C/G", lyrics: ["Lu-"] });
    }
  }
  return parseProject(p);
}

test.each([["legada", false], ["com títulos", true]] as const)(
  "a referência coincide com a armadura do próprio exercício em folha %s", (_, named) => {
  const p = sheet(named);
  const keys = pagePlan(p, 4).flat().flatMap(row => row.staves[1]!.measures.map(bar => bar.key));
  expect(keys).toEqual(["Gm","Gm","C","C"]);
  expect(transposeReference(p, undefined, 2)).toBe("C");
  expect(transposeReference(p, p.score.parts[2]!.id, 3)).toBe("C");
  const request = { start: 2, end: 2, target: "Bb", direction: "down" as const };
  expect(previewTransposition(p, request)).toMatchObject({
    sourceKey: "C", resultKey: "Bb", semitones: -2, skipped: 1,
    sampleChord: { before: "C/G", after: "Bb/F" },
  });
  const result = transposeMusic(p, request);
  expect(result.layouts).toEqual(p.layouts);
  expect(result.score.parts[0]).toEqual(p.score.parts[0]);
  for (const line of staffs(result.score).slice(1)) {
    expect(line.measures.map(m => m.key)).toEqual(["Gm", undefined, "Bb", "C"]);
    expect(line.measures[2]!.voices[0]!.events[0]).toMatchObject({ midi: 58, chord: "Bb/F", lyrics: ["Lu-"] });
  }
});

test("encerrar o trecho na última barra do exercício mantém o próximo intacto", () => {
  const p = sheet();
  const before = structuredClone(p);
  const result = transposeMusic(p, { semitones: 2, end: 1 });
  for (const [i, line] of staffs(result.score).entries())
    expect(line.measures.slice(2)).toEqual(staffs(before.score)[i]!.measures.slice(2));
  expect(p).toEqual(before);
});

test("um intervalo sobre dois exercícios transpõe as duas referências e recompõe a correta ao sair", () => {
  const p = sheet(true);
  const options = { semitones: 2, start: 1, end: 2 };
  const preview = previewTransposition(p, options);
  expect(preview.keys).toBe(6);
  const result = transposeMusic(p, options);
  for (const line of staffs(result.score).slice(1)) {
    expect(line.measures.map(m => m.key)).toEqual(["Gm","Am","D","C"]);
    expect(line.measures[2]!.voices[0]!.events[0]).toMatchObject({ midi: 62, chord: "D/A" });
  }
});

test("ao manter as armaduras, a grafia automática da cifra segue o tom local de cada exercício", () => {
  const p = sheet();
  const result = transposeMusic(p, { semitones: 1, keys: false });
  for (const line of staffs(result.score).slice(1)) {
    expect(line.measures.map(m => m.key)).toEqual(["Gm", undefined, undefined, undefined]);
    expect(line.measures[1]!.voices[0]!.events[0]).toMatchObject({ chord: "Db/Ab" });
    expect(line.measures[2]!.voices[0]!.events[0]).toMatchObject({ chord: "C#/G#" });
  }
});
