import { expect, test } from "vitest";
import { writeXml } from "../../../src/workers/export/xml";
import { readXml } from "../../../src/workers/import/xml";
import { controls } from "./controls";
import { attributes, bundle, measure, rest, score } from "./samples";

const backup = "<backup><duration>24</duration></backup>";
const lower = "<voice>5</voice><staff>2</staff>";
const lowerRest = rest.replace("</note>", lower + "</note>");
const pitch = "<pitch><step>D</step><octave>4</octave></pitch>";
const harmony = "<harmony><root><root-step>G</root-step></root><kind>major</kind><staff>2</staff></harmony>";
const dynamics = "<direction><direction-type><dynamics><mf/></dynamics></direction-type>" + lower + "</direction>";
const notes = "<note>" + pitch + '<duration>12</duration><tie type="start"/>' + lower +
  '<notations><technical><string>1</string></technical></notations>' +
  '<lyric number="1"><text>Sol</text></lyric><lyric number="1"><text>Luz</text></lyric></note>' +
  "<note>" + pitch + "<duration>12</duration>" + lower + "</note>";
const first = attributes.replace("</attributes>", "<staves>2</staves></attributes>") + rest + backup + lowerRest;
const source = score(measure(first) + measure(rest + backup + harmony.repeat(2) + dynamics.repeat(2) + notes, 2));

test.each(["musicxml", "mxl"] as const)("SM-47 · cada perda de sinal aponta à pauta e à barra corretas em %s", target => {
  const { report } = readXml(target === "mxl" ? bundle(source) : source);
  const part = report.parts[0]!;
  expect(part.source).toMatchObject({ chords: 2, lyrics: 2, dynamics: 2, tabs: 1, ties: 1 });
  expect(part.result).toMatchObject({ chords: 1, lyrics: 1, dynamics: 1, tabs: 0, ties: 0 });
  expect(part.checks).toMatchObject({ anchors: { changed: 0 }, pitches: { changed: 0 }, links: { changed: 5 } });
  expect(part.issues).toHaveLength(5);
  for (const [field, start, end] of [
    ["chords", "2", "1"], ["lyrics", "2", "1"], ["dynamics", "2", "1"], ["tabs", "1", "0"], ["ties", "1", "0"],
  ]) {
    expect(part.issues).toContainEqual(expect.objectContaining({
      field, kind: "links", staff: 2, measure: 2, source: start, result: end,
    }));
  }
});

test("SM-47 · a expressão truncada e o fim de ligadura sem início têm amostras próprias", () => {
  const note = (marks: string) => "<note>" + pitch + "<duration>12</duration>" + marks + "</note>";
  const body = note('<tie type="stop"/><notations><slur type="start"/></notations>') + note("");
  const { report } = readXml(score(measure(attributes + body)));
  const issues = report.parts[0]!.issues;
  expect(issues).toContainEqual(expect.objectContaining({ field: "slurs", measure: 1, voice: 1, staff: 1 }));
  expect(issues).toContainEqual(expect.objectContaining({ field: "tieStops", measure: 1, voice: 1, staff: 1 }));
});

test("SM-47 · os controles compatíveis mantêm os sinais, inclusive na passagem de barra", () => {
  for (const create of [controls.conjunto, controls.versos, controls.cordas, controls.bateria]) {
    const { report } = readXml(writeXml(create(), "mxl").bytes);
    for (const part of report.parts) {
      expect(part.issues).toEqual([]);
      expect(part.checks).toMatchObject({ links: { changed: 0 } });
    }
  }
});
