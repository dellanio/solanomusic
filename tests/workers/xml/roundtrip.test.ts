import { expect, it } from "vitest";
import { writeXml } from "../../../src/workers/export/xml";
import { readXml } from "../../../src/workers/import/xml";
import { attributes, measure, rest, score } from "./samples";

const backup = "<backup><duration>24</duration></backup>";
const e = "<pitch><step>E</step><octave>4</octave></pitch>";
const c = "<pitch><step>C</step><octave>4</octave></pitch>";
const whole = "<duration>24</duration>";
const harmony = "<harmony><root><root-step>F</root-step></root><kind>major</kind></harmony>";

it("ancora a cifra após o recuo na voz seguinte mesmo com ataque simultâneo", () => {
  const data = score(measure(attributes + "<note>" + e + whole + "<voice>1</voice></note>" +
    backup + harmony + "<note>" + c + whole + "<voice>2</voice></note>"));
  const input = readXml(data);
  const check = (result: typeof input) => {
    const voices = result.project.score.parts[0]!.measures[0]!.voices;
    expect(voices[0]!.events[0]).not.toHaveProperty("chord");
    expect(voices[1]!.events[0]).toMatchObject({ chord: "F", midi: 60 });
  };
  check(input);
  check(readXml(writeXml(input.project, "mxl").bytes));
});

it("preserva a posição de TAB de cada altura do acorde na mesma pauta", () => {
  const tuning = '<staff-details><staff-tuning line="1"><tuning-step>B</tuning-step><tuning-octave>3</tuning-octave></staff-tuning>' +
    '<staff-tuning line="2"><tuning-step>E</tuning-step><tuning-octave>4</tuning-octave></staff-tuning></staff-details>';
  const data = score(measure(attributes.replace("</attributes>", tuning + "</attributes>") +
    "<note>" + e + whole + "<notations><technical><string>1</string><fret>0</fret></technical></notations></note>" +
    "<note><chord/>" + c + whole + "<notations><technical><string>2</string><fret>1</fret></technical></notations></note>"));
  const input = readXml(data);
  const check = (result: typeof input) => {
    expect(result.project.score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({
      midi: 64, tab: { string: 1, fret: 0 }, extra: [60], extraTabs: [{ string: 2, fret: 1 }],
    });
    expect(result.report.result.tabs).toBe(2);
    expect(result.report.losses).toEqual([]);
  };
  check(input);
  check(readXml(writeXml(input.project).bytes));
});

it("não encurta silenciosamente a ligadura de expressão até a nota vizinha", () => {
  const data = score(measure(attributes + "<note>" + c + '<duration>8</duration><notations><slur type="start"/></notations></note>' +
    "<note>" + e + "<duration>8</duration></note>" +
    "<note>" + c + '<duration>8</duration><notations><slur type="stop"/></notations></note>'));
  const result = readXml(data);
  const events = result.project.score.parts[0]!.measures[0]!.voices[0]!.events;
  expect(events[0]!.marks ?? []).not.toContain("slur");
  expect(result.report.warnings.join(" ")).toMatch(/c\. 1.*ligadura/i);
});

it("contabiliza na cota as vozes, compassos e pausas que a normalização cria", () => {
  const voices = Array.from({ length: 16 }, (_, i) => "<note><rest/>" + whole +
    "<voice>" + (i + 1) + "</voice><staff>" + (1 + Math.floor(i / 4)) + "</staff></note>").join(backup);
  const first = measure(attributes.replace("</attributes>", "<staves>4</staves></attributes>") + voices);
  const sparse = score(first + Array.from({ length: 2399 }, (_, i) => measure(rest, i + 2)).join(""));
  expect(() => readXml(sparse)).toThrow(expect.objectContaining({ status: 413 }));
}, 15000);
