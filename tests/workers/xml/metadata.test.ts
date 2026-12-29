import { strFromU8, strToU8 } from "fflate";
import { expect, it } from "vitest";
import { writeXml } from "../../../src/workers/export/xml";
import { readXml } from "../../../src/workers/import/xml";
import { attributes, header, measure, plain } from "./samples";

const bar = measure(attributes.replace("</attributes>", "<transpose><diatonic>-1</diatonic>" +
  "<chromatic>-2</chromatic><octave-change>-1</octave-change></transpose></attributes>") +
  "<note><pitch><step>D</step><octave>5</octave></pitch><duration>24</duration></note>");
const data = strToU8('<score-partwise version="4.0"><identification>' +
  '<creator type="composer">A &amp; B</creator><creator type="arranger">C &lt; D</creator>' +
  '</identification>' + header + '<part id="P1">' + bar + '</part></score-partwise>');

it("mantém compositor e arranjador em campos próprios na ida e na volta", () => {
  const project = readXml(data).project;
  const expected = { composer: "A & B", arranger: "C < D" };
  expect(project.layouts).toMatchObject(expected);
  const output = writeXml(project);
  expect(strFromU8(output.bytes)).toContain('<creator type="composer">A &amp; B</creator>');
  expect(readXml(output.bytes).project.layouts).toMatchObject(expected);
});

it("soma a oitava ao intervalo diatônico e cromático uma única vez", () => {
  const input = readXml(data).project;
  const expected = { writtenOffset: 14, writtenDiatonic: 8 };
  expect(input.instruments[0]).toMatchObject(expected);
  const again = readXml(writeXml(input).bytes).project;
  expect(again.instruments[0]).toMatchObject(expected);
  expect(again.score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({ midi: 60 });
});

it("avisa sobre ajustes de diagramação local que não viajam em MusicXML", () => {
  const project = readXml(plain).project;
  const settings = { ...project.layouts, overrides: [{ heading: "Caderno de ensaio", staffSize: 7 }] };
  expect(writeXml({ ...project, layouts: settings }).warnings.join(" ")).toMatch(/diagramação/i);
});
