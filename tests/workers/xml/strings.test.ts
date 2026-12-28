import { strFromU8, strToU8 } from "fflate";
import { expect, test } from "vitest";
import { midiBytes } from "../../../src/core/play/midi";
import { tunePart } from "../../../src/web/ensemble/formation";
import { writeXml } from "../../../src/workers/export/xml";
import { readXml } from "../../../src/workers/import/xml";
import { inspectArchive } from "../../../src/workers/import/limits";
import { messages } from "../../core/play/sample";
import { tiedGuitar } from "../../web/strings-fixture";
import { guitar } from "./controls";

test.each(["musicxml", "mxl"] as const)("M07 · %s conserva as duas digitações da altura ligada na 3ª voz", format => {
  for (const mode of ["pitch","position"] as const) {
    const p = tiedGuitar(mode === "pitch" ? "guitar" : "electric-guitar");
    const id = p.score.parts[0]!.id;
    if (mode === "pitch") tunePart(p, id, [63,59,55,50,45,40], 0, mode);
    else tunePart(p, id, [64,59,55,50,45,40], 2, mode);
    const result = writeXml(p, format);
    const xml = strFromU8(inspectArchive(result.bytes).document);
    expect(xml).toContain("<harmony");
    expect(result.warnings.join(" ")).not.toMatch(/cifra sem equivalente/i);
    const { project } = readXml(result.bytes);
    const part = project.score.parts[0]!;
    const notes = part.measures.flatMap(m => m.voices.flatMap(v => v.events)).filter(e => e.kind === "note");
    const [melody, bass] = mode === "pitch" ? [64,55] : [66,57];
    expect(notes).toMatchObject([
      { midi:melody, extra:[bass], tab:{string:1, fret:mode === "pitch" ? 1 : 0},
        extraTabs:[{string:3,fret:0}], chord:"Mi/Sol", lyrics:["Ar"], marks:["tie"] },
      { midi:melody, extra:[bass], tab:{string:2,fret:5}, extraTabs:[{string:3,fret:0}] },
    ]);
    const track = messages(midiBytes(project))[1]!;
    for (const [code,tick] of [[9,1440],[8,3840]] as const) {
      expect(track.filter(e=>e.status>>4===code).map(e=>[e.tick,e.data[0]])).toEqual([[tick,melody],[tick,bass]]);
    }
  }
});

const diagram = {
  strings:[64,59,55,50,45,40], capo:2, firstFret:1,
  frets:[0,2,0,0,0,null], fingers:[null,2,null,null,null,null],
};

function written(chord: string) {
  const p = guitar();
  Object.assign(p.score.parts[0]!.measures[0]!.voices[0]!.events[0]!, { chord, diagram });
  return strFromU8(writeXml(p).bytes);
}

test.each([
  "Ré/Fá♯", "Ré7M/Fá♯", "  Ré / Fá sustenido  ", "Re\u0301/Fa\u0301♯", "D♮m7/F♯", "D##/Fbb", "Eb/Bb",
])("SM-19 · %s conserva cifra, casas, dedos, cordas soltas e abafadas em MusicXML", chord => {
  const xml = written(chord);
  expect(xml).toContain("<harmony");
  expect(xml).toContain("<frame>");
  const { project } = readXml(strToU8(xml));
  expect(project.score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({ chord, diagram });
});

test("SM-19 · a semântica alterada no outro editor prevalece sobre a grafia antiga", () => {
  const xml = written("Ré/Fá♯");
  expect(xml).toContain('<root-step text="Ré">D</root-step>');
  expect(xml).toContain('<bass-step text="Fá">F</bass-step>');
  expect(xml).toContain("<bass-alter>1</bass-alter>");
  const edited = xml.replace('text="Ré">D</root-step>', 'text="Ré">G</root-step>');
  const { project, report } = readXml(strToU8(edited));
  expect(project.score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({ chord:"G/F#", diagram });
  expect(report.warnings.join(" ")).toMatch(/grafia/i);
});
