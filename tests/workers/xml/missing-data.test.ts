import { strFromU8, strToU8 } from "fflate";
import { expect, test } from "vitest";
import { writeXml } from "../../../src/workers/export/xml";
import { readXml } from "../../../src/workers/import/xml";
import { guitar } from "./controls";
import { attributes, bundle, measure, score } from "./samples";

test.each([0, 2])("SM-47 · com %i digitações de três, preservar sons e alertar sobre posições ausentes", kept => {
  const raw = strFromU8(writeXml(guitar()).bytes);
  let index = 0;
  const xml = strToU8(raw.replace(/<technical>.*?<\/technical>/g, content => ++index <= kept ? content : ""));
  for (const bytes of [xml, bundle(xml)]) {
    const original = bytes.slice();
    const { report, project } = readXml(bytes);
    expect(report.warnings.join(" ")).toMatch(/c\. 1.*TAB incompleta/i);
    expect(report.warnings.join(" ")).toMatch(/TAB.*Verovio.*transposição.*capotraste/i);
    expect(report.losses).toEqual([]);
    expect(report.source.tabs).toBe(kept);
    expect(report.result.tabs).toBe(kept);
    expect(project.score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({ midi: 62, extra: [66, 69] });
    expect(bytes).toEqual(original);
  }
});

test("SM-49 · apojatura em TAB mantém altura e avisa que não tem posição própria", () => {
  const project = guitar();
  Object.assign(project.score.parts[0]!.measures[0]!.voices[0]!.events[0]!, { grace: [64], marks: ["acciaccatura"] });
  const { bytes, warnings } = writeXml(project);
  expect(warnings.join(" ")).toMatch(/c\. 1.*ornamento.*TAB/i);
  const back = readXml(bytes);
  expect(back.report.warnings.join(" ")).toMatch(/c\. 1.*ornamento.*TAB/i);
  expect(back.project.score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({ grace: [64], midi: 62 });
});

const note = "<note><pitch><step>G</step><octave>4</octave></pitch><duration>12</duration></note>";
const mark = (bpm: number, tempo: string, id = "") => "<direction" + id + "><direction-type><metronome>" +
  "<beat-unit>half</beat-unit><per-minute>" + bpm + "</per-minute></metronome></direction-type>" +
  '<sound tempo="' + tempo + '"/></direction>';

test.each(["0", "", "inválido"])("SM-46 · o som %s sem valor utilizável não apaga o metrônomo escrito", tempo => {
  const result = readXml(score(measure(attributes + mark(55, tempo) + note + note)));
  expect(result.project.score.parts[0]!.measures[0]).toMatchObject({ bpm: 55, tempoUnit: [1, 2] });
  expect(result.report.warnings.join(" ")).toMatch(/c\. 1.*metrônomo/i);
});

test("SM-46 · som em semínimas e indicação válida divergentes mantêm a execução e sinalizam o conflito", () => {
  const { project, report } = readXml(score(measure(attributes + mark(55, "120") + note + note)));
  expect(project.score.parts[0]!.measures[0]!.bpm).toBe(120);
  expect(project.score.parts[0]!.measures[0]!.tempoUnit).toBeUndefined();
  expect(report.warnings.join(" ")).toMatch(/metrônomo.*divergentes/i);
});

test.each([false, true])("SM-46 · uma variação curta só preenche a barra se a anacruse for real (%s)", pickup => {
  const begin = '<direction id="SMgradual-P1-1-start"><direction-type><words>rit.</words></direction-type></direction>';
  const close = mark(40, "80", ' id="SMgradual-P1-1-end"');
  const xml = score(measure(attributes + mark(60, "120") + begin + note + close, pickup ? 0 : 1));
  const { project, report } = readXml(xml);
  const bar = project.score.parts[0]!.measures[0]!;
  if (pickup) {
    expect(bar).toMatchObject({ pickup: [1, 2], tempoTo: 40 });
    expect(report.warnings.join(" ")).toMatch(/gradual.*Verovio/i);
  } else {
    expect(bar.tempoTo).toBeUndefined();
    expect(bar.voices[0]!.events[0]!.text).toBe("rit.");
    expect(report.warnings.join(" ")).toMatch(/gradual.*texto/i);
  }
});
