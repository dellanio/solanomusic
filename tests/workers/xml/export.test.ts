import { strFromU8, unzipSync } from "fflate";
import { expect, it } from "vitest";
import type { Project } from "../../../src/core/archive";
import { readXml } from "../../../src/workers/import/xml";
import { writeXml, writeXmlBlocks } from "../../../src/workers/export/xml";
import { ornament } from "./samples";

const start = [0, 1] as const;
const duration = [1, 4] as const;
const meter = [2, 4] as const;
const whole = [1, 2] as const;
const drum = { id: "caixa", name: "Caixa", line: 5, head: "X" as const, midi: 38 };
function project(): Project {
  const guitar = { id: "g", name: "Violão", writtenOffset: 12, program: 24, strings: [64, 59, 55, 50, 45, 40], frets: 24 };
  const kit = { id: "k", name: "Bateria", writtenOffset: 0, percussion: true, kit: [drum] };
  const lead = {
    id: "a", kind: "note" as const, midi: 65, tab: { string: 1, fret: 1 }, start, duration,
    chord: "Dm/F", lyrics: ["Vê-", "A & B"], marks: ["mf", "tie", "accent"],
  };
  const hit = { id: "d", kind: "note" as const, midi: 38, hit: "caixa", head: "X" as const, start, duration: whole };
  return {
    instruments: [guitar, kit], layouts: { view: "concert", bpm: 106, breaks: [] },
    score: { id: "s", revision: 4, title: "<Som> & sinal", parts: [
      { id: "p", instrumentId: "g", measures: [{ id: "m", meter, key: "F", rehearsal: "A", voices: [
        { id: "v1", events: [lead, { id: "b", kind: "note", midi: 65, start: duration, duration, text: "sem <pressa>" }] },
        { id: "v2", events: [{ id: "c", kind: "note", midi: 50, extra: [53], start, duration: whole }] },
      ] }] },
      { id: "q", instrumentId: "k", measures: [{ id: "n", meter, clef: "percussion", voices: [{ id: "v3", events: [hit] }] }] },
    ] },
  };
}

it.each(["musicxml", "mxl"] as const)("reabre %s 4.0 com âncoras, som real, TAB e percussão", target => {
  const input = project();
  const original = structuredClone(input);
  const output = writeXml(input, target);
  expect(input).toEqual(original);
  const zip = target === "mxl" ? unzipSync(output.bytes) : null;
  if (zip) expect(strFromU8(zip["mimetype"]!)).toBe("application/vnd.recordare.musicxml");
  const xml = strFromU8(zip ? zip["score.musicxml"]! : output.bytes);
  expect(xml).toContain('<score-partwise version="4.0">');
  expect(xml).toContain("<midi-unpitched>39</midi-unpitched>");
  expect(xml).toContain("<midi-program>25</midi-program>");
  expect(xml).toContain("<octave>5</octave>");
  expect(xml).toContain('<tie type="stop"');
  expect(xml).toContain("<backup>");
  expect(xml).toContain("&lt;Som&gt; &amp; sinal");
  const { project: result, report } = readXml(output.bytes);
  expect(result.score.title).toBe("<Som> & sinal");
  expect(result.instruments[0]).toMatchObject({ writtenOffset: 12, strings: [64, 59, 55, 50, 45, 40], program: 24 });
  expect(result.instruments[1]).toMatchObject({ percussion: true, kit: [expect.objectContaining({ midi: 38 })] });
  const bar = result.score.parts[0]!.measures[0]!;
  expect(bar).toMatchObject({ meter, key: "F", rehearsal: "A" });
  expect(bar.voices).toHaveLength(2);
  expect(bar.voices[0]!.events).toMatchObject([
    { midi: 65, tab: { string: 1, fret: 1 }, start, duration, lyrics: ["Vê-", "A & B"],
      marks: expect.arrayContaining(["mf", "tie", "accent"]), chord: "Dm/F" },
    { midi: 65, start: duration, text: "sem <pressa>" },
  ]);
  expect(bar.voices[1]!.events).toMatchObject([{ midi: 50, extra: [53], duration: whole }]);
  expect(result.score.parts[1]!.measures[0]!.voices[0]!.events).toMatchObject([{ midi: 38, head: "X", hit: expect.any(String) }]);
  expect(report.result).toMatchObject({ notes: 5, parts: 2, measures: 1, tabs: 1, ties: 1, percussion: 1, dynamics: 1 });
  expect(report.losses).toEqual([]);
});

it("preserva duas pautas de piano em uma parte com claves independentes", () => {
  const input = project();
  const lower = { id: "left", measures: [{ id: "leftm", meter, clef: "bass" as const,
    voices: [{ id: "lv", events: [{ kind: "note" as const, id: "low", midi: 40, start, duration: whole }] }] }] };
  const part = { ...input.score.parts[0]!, staves: [lower] };
  input.score.parts = [part];
  const result = readXml(writeXml(input).bytes).project;
  expect(result.score.parts).toHaveLength(1);
  expect(result.score.parts[0]).toMatchObject({ staves: [{ measures: [
    { clef: "bass", voices: [{ events: [{ midi: 40, start, duration: whole }] }] },
  ] }] });
});

it("reexporta a tercina com apojatura, sem deslocar ataques", () => {
  const result = writeXml(readXml(ornament).project);
  const xml = strFromU8(result.bytes);
  expect(xml).toContain("<grace");
  expect(xml.match(/<time-modification>/g)).toHaveLength(3);
  const again = readXml(result.bytes);
  expect(again.report.result).toMatchObject({ grace: 1, notes: 4, measures: 2 });
  expect(again.project.score.parts[0]!.measures[0]!.voices[0]!.events[2]!.start).toEqual([1, 6]);
});

it("sinaliza recurso não portável e separa blocos sem usar títulos como caminho", () => {
  const input = project();
  input.score.parts[0]!.measures[0]!.voices[0]!.events[0]!.marks!.push("desconhecido");
  const outputs = writeXmlBlocks([input, { ...input, score: { ...input.score, title: "../Outra" } }]);
  expect(outputs.map(o => o.name)).toEqual(["01.musicxml", "02.musicxml"]);
  expect(outputs[0]!.warnings.join(" ")).toMatch(/c\. 1.*desconhecido/i);
  expect(outputs[0]!.warnings.every(w => w.startsWith("Exercício 1 · "))).toBe(true);
  expect(outputs[1]!.warnings.some(w => w.startsWith("Exercício 2 · ") && w.includes("desconhecido"))).toBe(true);
  expect(readXml(outputs[1]!.bytes).project.score.title).toBe("../Outra");
});
