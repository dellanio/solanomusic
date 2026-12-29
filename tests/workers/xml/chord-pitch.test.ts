import { strFromU8, strToU8 } from "fflate";
import { expect, test } from "vitest";
import { writeXml } from "../../../src/workers/export/xml";
import { readXml } from "../../../src/workers/import/xml";
import { inspectArchive } from "../../../src/workers/import/limits";
import { ensemble } from "./controls";
import { attributes, measure, score } from "./samples";

function winds(chord = "C/G") {
  const p = ensemble();
  for (const part of p.score.parts.slice(0, 2)) {
    Object.assign(part.measures[0]!.voices[0]!.events[0]!, { chord });
  }
  return p;
}

test.each(["musicxml", "mxl"] as const)("SM-49 · raiz e baixo seguem a escrita da parte em %s", target => {
  const p = winds();
  const output = writeXml(p, target);
  const xml = strFromU8(inspectArchive(output.bytes).document);
  expect([...xml.matchAll(/<root-step>([A-G])<\/root-step>/g)].map(m => m[1])).toEqual(["D", "A", "C"]);
  expect([...xml.matchAll(/<bass-step>([A-G])<\/bass-step>/g)].map(m => m[1])).toEqual(["A", "E"]);
  p.layouts.view = "concert";
  expect(writeXml(p, target).bytes).toEqual(output.bytes);
  const { project, report } = readXml(output.bytes);
  expect(report.losses).toEqual([]);
  for (const part of project.score.parts.slice(0, 2)) {
    expect(part.measures[0]!.voices[0]!.events[0]).toMatchObject({ midi: 60, chord: "C/G" });
  }
});

test("SM-46 · uma cifra escrita sem identificadores particulares entra em som real", () => {
  const attr = attributes.replace("</attributes>", "<transpose><chromatic>-2</chromatic></transpose></attributes>");
  const chord = "<harmony><root><root-step>D</root-step></root><kind>minor-seventh</kind>" +
    "<bass><bass-step>A</bass-step></bass></harmony>";
  const note = "<note><pitch><step>D</step><octave>4</octave></pitch><duration>24</duration></note>";
  const { project } = readXml(score(measure(attr + chord + note)));
  expect(project.score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({ midi: 60, chord: "Cm7/G" });
});

test("SM-46 · recupera a grafia quando há duas leituras possíveis e respeita a edição posterior", () => {
  const p = winds("Eb/Bb");
  const output = writeXml(p);
  const xml = strFromU8(output.bytes);
  expect(xml).toContain("<root-step>F</root-step>");
  expect(output.warnings.join(" ")).toMatch(/cifra.*grafia|grafia.*cifra/i);
  expect(readXml(output.bytes).project.score.parts[0]!.measures[0]!.voices[0]!.events[0])
    .toMatchObject({ chord: "Eb/Bb" });
  const edited = xml.replace("<root-step>F</root-step>", "<root-step>G</root-step>");
  const { project, report } = readXml(strToU8(edited));
  expect(project.score.parts[0]!.measures[0]!.voices[0]!.events[0])
    .toMatchObject({ chord: expect.stringMatching(/^F\//) });
  expect(report.warnings.join(" ")).toMatch(/c\. 1.*cifra.*grafia|c\. 1.*grafia.*cifra/i);
});

test("SM-47 · a apresentação personalizada da cifra precisa de conferência", () => {
  const chord = '<harmony><root><root-step text="Dó">C</root-step></root><kind text="7M">major-seventh</kind></harmony>';
  const note = "<note><pitch><step>C</step><octave>4</octave></pitch><duration>24</duration></note>";
  const { project, report } = readXml(score(measure(attributes + chord + note)));
  expect(project.score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({ chord: "Cmaj7" });
  expect(report.warnings.join(" ")).toMatch(/c\. 1.*cifra/i);
});
