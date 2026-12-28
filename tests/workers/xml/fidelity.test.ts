import { strFromU8 } from "fflate";
import { expect, it } from "vitest";
import { writeXml } from "../../../src/workers/export/xml";
import { readXml } from "../../../src/workers/import/xml";
import { countProject } from "../../../src/workers/import/diff";
import { controls, drums, verses } from "./controls";
import { attributes, measure, score } from "./samples";

it.each(Object.keys(controls) as (keyof typeof controls)[])("preserva o controle sintético %s em XML e MXL", key => {
  const input = controls[key]();
  const expected = countProject(input);
  const first = readXml(writeXml(input).bytes, expected);
  expect(first.report.losses).toEqual([]);
  expect(first.report.result).toEqual(expected);
  const packed = readXml(writeXml(input, "mxl").bytes, expected);
  expect(packed.report).toEqual(first.report);
  expect(packed.project.score.parts).toEqual(first.project.score.parts);
  expect(packed.project.instruments).toEqual(first.project.instruments);
});

it("fecha a palavra na mesma estrofe depois da pausa e da mudança de compasso", () => {
  const xml = strFromU8(writeXml(verses()).bytes);
  expect(xml).toContain('<lyric number="1"><syllabic>end</syllabic><text>ve</text>');
  expect(xml).toContain('<lyric number="2"><syllabic>end</syllabic><text>zul</text>');
});

it("identifica início, continuação e fim do melisma de três notas", () => {
  const { bytes } = writeXml(verses());
  const xml = strFromU8(bytes);
  expect(xml).toContain('<text>Luz</text><extend type="start"/>');
  expect(xml.match(/<extend[^>]*>/g)).toEqual(['<extend type="start"/>', '<extend type="continue"/>', '<extend type="stop"/>']);
  const result = readXml(bytes);
  expect(result.report.warnings.join(" ")).not.toMatch(/extens|elisões/i);
  expect(result.project.score.parts[0]!.measures[1]!.voices[0]!.events.slice(1)).toMatchObject([
    { lyrics: ["Luz"] }, { lyrics: ["_"] }, { lyrics: ["_"] },
  ]);
});

it("distingue as duas ligaduras simultâneas que cruzam a mesma barra", () => {
  const xml = strFromU8(writeXml(verses()).bytes);
  const numbers = (type: string) => (xml.match(/<slur [^>]+>/g) ?? [])
    .filter(node => node.includes('type="' + type + '"'))
    .map(node => node.match(/number="(\d+)"/)?.[1] ?? "1");
  expect(new Set(numbers("start")).size).toBe(2);
  expect(numbers("stop")).toEqual(numbers("start"));
});

it("vincula a apojatura de percussão ao chimbal, sem gerar nota afinada", () => {
  const { bytes } = writeXml(drums());
  const xml = strFromU8(bytes);
  const notes = xml.match(/<note>.*?<\/note>/g)!;
  expect(notes[0]).toContain("<unpitched>");
  expect(notes[0]).toContain("<notehead>x</notehead>");
  expect(notes[0]).not.toContain("<pitch>");
  const device = notes[0]!.match(/<instrument id="([^"]+)"/)?.[1];
  expect(device).toBeTruthy();
  expect(notes[3]).toContain('<instrument id="' + device + '"');
  const reopened = readXml(bytes);
  expect(reopened.project.score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({ midi: 38, grace: [42] });
});

it("avisa quando o tempo especial ou os traços de um grupo de ornamentos não cabem no modelo", () => {
  const pitch = "<pitch><step>C</step><octave>4</octave></pitch>";
  const { report } = readXml(score(measure(attributes +
    '<note><grace slash="yes" steal-time-following="20"/>' + pitch + "</note>" +
    '<note><grace slash="no"/>' + pitch + "</note>" +
    "<note>" + pitch + "<duration>24</duration></note>")));
  expect(report.warnings.join(" ")).toMatch(/c\. 1.*ornamento.*tempo|c\. 1.*tempo.*ornamento/i);
  expect(report.warnings.join(" ")).toMatch(/c\. 1.*(traço|barra|misto)/i);
});

it("preserva uma chave MIDI tocada em posições distintas e avisa se o mapa for ambíguo", () => {
  const xml = strFromU8(writeXml(drums()).bytes)
    .replace("<midi-unpitched>47</midi-unpitched>", "<midi-unpitched>39</midi-unpitched>");
  const { project, report } = readXml(new TextEncoder().encode(xml));
  const notes = project.score.parts[0]!.measures[0]!.voices[0]!.events;
  expect(notes).toMatchObject([{ midi: 38 }, { midi: 37 }, { midi: 42 }, { midi: 38, head: "CX" }]);
  expect(report.warnings.join(" ")).toMatch(/c\. 1.*(golpe|percussão|mapa)/i);
});
