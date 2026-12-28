import { strFromU8, strToU8 } from "fflate";
import { expect, test } from "vitest";
import { writeXml } from "../../../src/workers/export/xml";
import { readXml } from "../../../src/workers/import/xml";
import { attributes, bundle, measure, score } from "./samples";

const note = (text: string) => "<note><pitch><step>D</step><octave>4</octave></pitch><duration>24</duration>" + text + "</note>";
const words = (n: string, word: string) => '<lyric number="' + n + '"><text>' + word + '</text></lyric>';
const defaults = '<defaults><lyric-language number="1" xml:lang="pt-BR"/>' +
  '<lyric-language number="canto" xml:lang="es"/></defaults>';
const headers = (music: string) => strToU8(strFromU8(score(music)).replace("<part-list>", defaults + "<part-list>"));

test.each(["musicxml", "mxl"] as const)("SM-46 · nome e ordem das estrofes não misturam os textos em %s", format => {
  const source = headers(measure(attributes + note(words("canto", "Luz"))) +
    measure(note(words("1", "Sol") + words("canto", "Mar")), 2) +
    measure(note(words("canto", "Flor")), 3));
  const input = readXml(format === "mxl" ? bundle(source) : source);
  for (const converted of [input, readXml(writeXml(input.project, format).bytes)]) {
    const voices = converted.project.score.parts[0]!.measures.map(bar => bar.voices[0]!);
    expect(voices[0]).toMatchObject({ lyricLanguages: [null, "es"], events: [{ lyrics: ["", "Luz"] }] });
    expect(voices[1]).toMatchObject({ lyricLanguages: ["pt-BR", "es"], events: [{ lyrics: ["Sol", "Mar"] }] });
    expect(voices[2]).toMatchObject({ lyricLanguages: [null, "es"], events: [{ lyrics: ["", "Flor"] }] });
    expect(converted.report.losses).toEqual([]);
  }
  expect(input.report.warnings.join(" ")).toMatch(/estrofe.*numera/i);
});

test("SM-46 · a língua indicada na sílaba prevalece sobre a da estrofe e sobre o padrão geral", () => {
  const source = headers(measure(attributes + note('<lyric number="1"><text xml:lang="fr">Un</text></lyric>' +
    words("canto", "Luz") + words("3", "Seis"))));
  const xml = strFromU8(source).replace("<defaults>", '<defaults><lyric-language xml:lang="pt"/>');
  const { project } = readXml(strToU8(xml));
  expect(project.score.parts[0]!.measures[0]!.voices[0]!.lyricLanguages).toEqual(["fr", "es", "pt"]);
});

test("SM-47 · rótulos e quebras da letra têm aviso localizado sem suprimir o texto", () => {
  const xml = '<lyric name="Coro" print-object="no"><text>Luz</text><end-line/></lyric>';
  const { project, report } = readXml(score(measure(attributes + note(xml))));
  expect(project.score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({ lyrics: ["Luz"] });
  expect(report.warnings.join(" ")).toMatch(/c\. 1.*letra.*(oculta|visível)/i);
  expect(report.warnings.join(" ")).toMatch(/c\. 1.*quebra.*letra/i);
});

test("SM-47 · um melisma sem destino e uma continuação sem apoio acusam a estrofe afetada", () => {
  const first = '<lyric number="1"><text>Luz</text><extend type="start"/></lyric>';
  const last = '<lyric number="2"><extend type="stop"/></lyric>';
  const { report } = readXml(score(measure(attributes + note(first)) + measure(note(last), 2)));
  const warnings = report.warnings.join(" ");
  expect(warnings).toMatch(/c\. 1.*melisma.*estrofe 1/i);
  expect(warnings).toMatch(/c\. 2.*melisma.*estrofe 2/i);
});

test("SM-46 · uma extensão completa pode atravessar a barra na mesma voz e estrofe", () => {
  const first = '<lyric number="1"><text>Luz</text><extend type="start"/></lyric>';
  const last = '<lyric number="1"><extend type="stop"/></lyric>';
  const { project, report } = readXml(score(measure(attributes + note(first)) + measure(note(last), 2)));
  expect(report.warnings.join(" ")).not.toMatch(/melisma|extensão/i);
  const xml = strFromU8(writeXml(project).bytes);
  expect(xml.match(/<extend[^>]+>/g)).toEqual(['<extend type="start"/>', '<extend type="stop"/>']);
});
