import { strFromU8 } from "fflate";
import { expect, test } from "vitest";
import { ensureVoice } from "../../../src/core/voices";
import { writeXml } from "../../../src/workers/export/xml";
import { readXml } from "../../../src/workers/import/xml";
import { example } from "../../core/play/sample";
import { attributes, measure, score, rest } from "./samples";

function fullPiano() {
  const { p, part } = example(2);
  for (const [s, line] of [part, ...part.staves!].entries()) {
    ensureVoice(p, line.id, 8);
    for (const [i, bar] of line.measures.entries()) {
      for (const [v, voice] of bar.voices.entries()) {
        voice.events = [{
          id: "n-" + [s, i, v].join("-"), kind: "note", start: [0, 1], duration: [1, 1],
          midi: 60 - s * 24 + v + i, marks: i === 0 ? ["slur"] : [],
          ...(v === 7 ? { crossStaff: true, lyrics: [s ? "Grave" : "Agudo"] } : {}),
        }];
      }
    }
  }
  return p;
}

test.each(["musicxml","mxl"] as const)("SM-49 · oito vozes por mão em %s sem trocar origens ou ligaduras", format => {
  const p = fullPiano();
  const out = writeXml(p, format);
  const { project, report } = readXml(out.bytes);
  expect(report.losses).toEqual([]);
  expect(report.source.voices).toBe(16);
  const part = project.score.parts[0]!;
  for (const [s, line] of [part, ...part.staves!].entries()) {
    for (const [i, m] of line.measures.entries()) {
      expect(m.voices).toHaveLength(8);
      for (const [v, voice] of m.voices.entries()) {
        expect(voice.events).toHaveLength(1);
        expect(voice.events[0]).toMatchObject({ midi: 60 - s * 24 + v + i, start: [0,1], duration: [1,1] });
        if (!i) expect(voice.events[0]!.marks).toContain("slur");
        if (v === 7) expect(voice.events[0]).toMatchObject({ crossStaff: true, lyrics: [s ? "Grave" : "Agudo"] });
      }
    }
  }
  if (format === "musicxml") {
    const xml = strFromU8(out.bytes);
    const ids = [...xml.matchAll(/<slur type="start" number="(\d+)"/g)].map(m => Number(m[1]));
    expect(ids.sort((a,b) => a-b)).toEqual(Array.from({length:16}, (_,i) => i+1));
  }
});

test("SM-46 · limita a quantidade por pauta e aceita identificadores externos não contíguos", () => {
  const input = (count: number) => score(measure(attributes + Array.from({length:count}, (_, i) =>
    rest.replace("</note>", "<voice>" + (i * 4 + 3) + "</voice></note>")).join("<backup><duration>24</duration></backup>")));
  expect(readXml(input(8)).project.score.parts[0]!.measures[0]!.voices).toHaveLength(8);
  expect(() => readXml(input(9))).toThrow(/oito vozes/i);
});
test("SM-49 · recusa a 17ª ligadura simultânea em vez de emitir um número inválido", () => {
  const p = fullPiano();
  const part = p.score.parts[0]!;
  part.staves!.push({id: "terceira", measures: part.measures.map((m, i) => ({
    ...m, id: "m-extra-" + i, voices: [{id: "v-extra-" + i, events: [{
      id: "e-extra-" + i, kind: "note", midi: 40, duration: [1,1], start: [0,1],
      marks: i ? [] : ["slur"],
    }]}],
  }))});
  for (const line of [part, ...part.staves!]) {
    for (const m of line.measures) for (const v of m.voices) {
      const e = v.events[0]!;
      if (e.kind === "note") delete e.crossStaff;
    }
  }
  expect(() => writeXml(p)).toThrow(/16 ligaduras/i);
  const first = part.measures[0]!.voices[0]!.events[0]!;
  delete first.marks;
  const xml = strFromU8(writeXml(p).bytes);
  expect([...xml.matchAll(/<slur type="start" number="(\d+)"/g)].every(m => +m[1]! <= 16)).toBe(true);
  expect(readXml(writeXml(p).bytes).report.losses).toEqual([]);
});
