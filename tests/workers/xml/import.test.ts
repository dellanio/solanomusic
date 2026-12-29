import { strFromU8, strToU8 } from "fflate";
import { writeXml } from "../../../src/workers/export/xml";
import { expect, it } from "vitest";
import { readXml } from "../../../src/workers/import/xml";
import { attributes, bundle, header, measure, ornament, rest, score } from "./samples";

it.each([["musicxml", ornament], ["mxl", bundle(ornament)]] as const)(
  "mantém o ornamento fora da duração da tercina e o ataque seguinte em %s", (format, data) => {
    const imported = readXml(data);
    expect(imported.format).toBe(format);
    expect(imported.version).toBe("4.0");
    expect(imported.report.result).toMatchObject({ measures: 2, notes: 4, grace: 1 });
    const [first, second] = imported.project.score.parts[0]!.measures;
    const events = first!.voices[0]!.events;
    expect(events[0]).toMatchObject({ midi: 62, grace: [62], marks: ["acciaccatura"] });
    expect(events.map(e => [e.start, e.duration])).toEqual([
      [[0, 1], [1, 12]], [[1, 12], [1, 12]], [[1, 6], [1, 12]], [[1, 4], [3, 4]],
    ]);
    expect(events[0]!.tuplet).toBeTruthy();
    expect(events.map(e => e.tuplet)).toEqual([events[0]!.tuplet, events[0]!.tuplet, events[0]!.tuplet, undefined]);
    expect(second!.voices[0]!.events).toMatchObject([{ midi: 62, start: [0, 1], duration: [1, 1] }]);
  },
);

it("normaliza timewise 3.1, transposição, recuo, avanço e vozes em som real", () => {
  const input = strToU8(`<score-timewise version="3.1">${header}<measure number="1"><part id="P1">
    <attributes><divisions>4</divisions><key><fifths>2</fifths></key>
    <time><beats>2</beats><beat-type>4</beat-type></time><transpose><chromatic>-2</chromatic></transpose></attributes>
    <direction><direction-type><dynamics><mf/></dynamics></direction-type><sound tempo="88"/></direction>
    <note><pitch><step>D</step><octave>4</octave></pitch><duration>8</duration><voice>1</voice></note>
    <backup><duration>8</duration></backup><forward><duration>4</duration></forward>
    <note><pitch><step>E</step><octave>4</octave></pitch><duration>4</duration><voice>2</voice>
    <lyric number="2"><syllabic>begin</syllabic><text>lu</text></lyric></note>
  </part></measure></score-timewise>`);
  const { project, version } = readXml(input);
  expect(version).toBe("3.1");
  expect(project.instruments[0]).toMatchObject({ name: "Teste & revisão", writtenOffset: 2 });
  const bar = project.score.parts[0]!.measures[0]!;
  // Ré escrito com chromatic = -2 corresponde a Dó em som real na grade.
  expect(bar).toMatchObject({ key: "C", meter: [2, 4], bpm: 88 });
  const exported = writeXml(project);
  const xml = strFromU8(exported.bytes);
  expect(xml).toContain("<key><fifths>2</fifths><mode>major</mode></key>");
  expect(xml).toContain("<transpose><chromatic>-2</chromatic></transpose>");
  expect(xml).toContain("<pitch><step>D</step><octave>4</octave></pitch>");
  for (const bytes of [exported.bytes, writeXml(project, "mxl").bytes]) {
    const again = readXml(bytes).project.score.parts[0]!.measures[0]!;
    expect(again.key).toBe("C");
    expect(again.voices[0]!.events[0]).toMatchObject({ midi: 60 });
    expect(again.voices[1]!.events[1]).toMatchObject({ midi: 62 });
  }
  expect(bar.voices[0]!.events).toMatchObject([{ midi: 60, marks: ["mf"], duration: [1, 2] }]);
  expect(bar.voices[1]!.events).toMatchObject([
    { kind: "rest", hidden: true, duration: [1, 4] }, { midi: 62, start: [1, 4], lyrics: ["", "lu-"] },
  ]);
});

it("lê anacruse e mudanças de divisões sem arredondar", () => {
  const data = score(measure(attributes + rest.replace("24", "6"), 0).replace('number="0"', 'number="0" implicit="yes"') +
    measure("<attributes><divisions>2</divisions></attributes>" + rest.replace("24", "8"), 1));
  const bars = readXml(data).project.score.parts[0]!.measures;
  expect(bars[0]!.pickup).toEqual([1, 4]);
  expect(bars[1]!.voices[0]!.events[0]!.duration).toEqual([1, 1]);
});

it("não corta a sequência nos compassos 200, 201 e final", () => {
  const bars = Array.from({ length: 203 }, (_, i) => measure(
    (i === 0 ? attributes : "") + (i === 199 || i === 200 || i === 202
      ? "<note><pitch><step>F</step><octave>3</octave></pitch><duration>24</duration></note>" : rest), i + 1));
  const { project } = readXml(score(bars.join("")));
  const result = project.score.parts[0]!.measures;
  expect(result).toHaveLength(203);
  expect(result.flatMap((bar, i) => bar.voices[0]!.events[0]!.kind === "note" ? [i + 1] : [])).toEqual([200, 201, 203]);
});

it.each([
  attributes + "<backup><duration>1</duration></backup>" + rest,
  attributes + rest.repeat(2),
  attributes + rest.replace("24", "0"),
  attributes + rest.replace("<rest/>", "<chord/><rest/>"),
  attributes.replace(">6<", ">0<") + rest,
  attributes + rest + "<forward><duration>10</duration></forward>",
])("interrompe uma estrutura temporal inválida (%#)", body => {
  expect(() => readXml(score(measure(body)))).toThrow(expect.objectContaining({ status: 422 }));
});

it("não inventa compassos ou partes declaradas e ausentes", () => {
  const missing = header.replace("</part-list>", '<score-part id="P2"><part-name>B</part-name></score-part></part-list>');
  const data = strToU8('<score-partwise version="4.0">' + missing + '<part id="P1">' +
    measure(attributes + rest) + "</part></score-partwise>");
  expect(() => readXml(data)).toThrow(expect.objectContaining({ status: 422 }));
});
