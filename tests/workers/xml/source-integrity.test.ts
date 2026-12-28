import { strFromU8, strToU8 } from "fflate";
import { expect, test } from "vitest";
import { writeXml } from "../../../src/workers/export/xml";
import { readXml } from "../../../src/workers/import/xml";
import { attributes, bundle, header, measure, rest, score } from "./samples";

// Controles sintéticos. Dois grupos de atributos no mesmo instante são
// permitidos. Não se pode inferir o tom real ao ler apenas o primeiro.
const pitch = "<pitch><step>D</step><octave>4</octave></pitch>";
const note = "<note>" + pitch + "<duration>24</duration></note>";
const key = "<key><fifths>2</fifths><mode>major</mode></key>";
const transpose = "<transpose><diatonic>-1</diatonic><chromatic>-2</chromatic></transpose>";
const harmony = "<harmony><root><root-step>D</root-step></root><kind>major</kind></harmony>";
const part = (body: string) => '<part id="P1">' + body + "</part>";

function source(version: string, style: string, one: string, two: string) {
  const body = style === "timewise" ? measure(part(one)) + measure(part(two), 2) :
    part(measure(one) + measure(two, 2));
  return strToU8("<score-" + style + ' version="' + version + '">' + header + body + "</score-" + style + ">");
}

for (const version of ["3.1", "4.0"]) for (const style of ["partwise", "timewise"]) {
  test("SM-46/49 · " + style + " " + version + " preserva armadura, cifra e eventos com atributos separados", () => {
    const first = attributes.replace("<time>", key + "<time>") + "<attributes>" + transpose + "</attributes>";
    const input = source(version, style, first + harmony + note, note);
    for (const bytes of [input, bundle(input)]) {
      const original = bytes.slice();
      const initial = readXml(bytes);
      expect(initial.version).toBe(version);
      expect(initial.project.score.parts[0]!.measures[0]!.key).toBe("C");
      for (const format of ["musicxml", "mxl"] as const) {
        const output = writeXml(initial.project, format);
        if (format === "musicxml") {
          expect(strFromU8(output.bytes)).toContain(key);
          expect(strFromU8(output.bytes)).toContain("<root><root-step>D</root-step></root><kind>major</kind>");
        }
        const again = readXml(output.bytes);
        expect(again.version).toBe("4.0");
        expect(again.report.losses).toEqual([]);
        expect(again.report.parts[0]!.issues).toEqual([]);
        const [a, b] = again.project.score.parts[0]!.measures;
        expect(a!.key).toBe("C");
        expect(a!.voices[0]!.events[0]).toMatchObject({ midi: 60, chord: "C", duration: [1, 1], start: [0, 1] });
        expect(b!.voices[0]!.events[0]).toMatchObject({ midi: 60, duration: [1, 1], start: [0, 1] });
      }
      expect(bytes).toEqual(original);
    }
  });
}

test("SM-46 · pauta adicional declarada no segundo bloco de atributos e recuo mantêm as mãos", () => {
  const first = attributes + "<attributes><staves>2</staves></attributes>";
  const music = note + "<backup><duration>24</duration></backup>" +
    rest.replace("</note>", "<voice>5</voice><staff>2</staff></note>");
  const { project, report } = readXml(source("4.0", "timewise", first + music, music));
  expect(project.score.parts[0]!.staves).toHaveLength(1);
  expect(report.parts[0]).toMatchObject({ source: { voices: 2, notes: 2, rests: 2 }, issues: [] });
});

const good = strFromU8(score(measure(attributes + note)));
const time = strFromU8(source("3.1", "timewise", attributes + note, note));
test.each([
  ["passo de altura duplicado", good.replace("</step>", "</step><step>F</step>")],
  ["oitava duplicada", time.replace("</octave>", "</octave><octave>5</octave>")],
  ["alterações contraditórias", good.replace("<octave>", "<alter>1</alter><alter>-1</alter><octave>")],
  ["divisões contraditórias", time.replace("</divisions>", "</divisions><divisions>12</divisions>")],
  ["nota indevida no cadastro de partes", good.replace("<part-list>", "<part-list>" + note)],
  ["harmonia fora de compasso", time.replace("<part-list>", harmony + "<part-list>")],
  ["duração deslocada fora da parte", good.replace("<part-list>", "<forward><duration>6</duration></forward><part-list>")],
  ["direção sem parte", time.replace("<part-list>", '<direction><sound tempo="120"/></direction><part-list>')],
  ["nota sob extensão desconhecida", good.replace("</measure>", "<other>" + note + "</other></measure>")],
])("SM-46 · interromper %s sem perder o arquivo recebido", (_, xml) => {
  for (const bytes of [strToU8(xml), bundle(strToU8(xml))]) {
    const original = bytes.slice();
    expect(() => readXml(bytes)).toThrow(expect.objectContaining({ status: 422 }));
    expect(bytes).toEqual(original);
  }
});
