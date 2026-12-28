import { strFromU8, strToU8 } from "fflate";
import { expect, test } from "vitest";
import { timing } from "../../../src/core/play/timeline";
import { writeXml } from "../../../src/workers/export/xml";
import { readXml } from "../../../src/workers/import/xml";
import { example } from "../../core/play/sample";
import { guitar } from "./controls";

function ramp() {
  const { p, measures } = example(3);
  Object.assign(p.layouts, { bpm: 80, tempoUnit: [3, 8] });
  Object.assign(measures[1]!, { bpm: 60, tempoUnit: [1, 2], tempoTo: 40 });
  return p;
}

test.each(["musicxml", "mxl"] as const)("SM-47 · a reabertura de %s separa o risco da TAB no leitor de uma perda na cópia", target => {
  const { bytes } = writeXml(guitar(), target);
  const { report } = readXml(bytes);
  expect(report.result.tabs).toBe(3);
  expect(report.losses).toEqual([]);
  expect(report.warnings.join(" ")).toMatch(/c\. 1.*TAB.*Verovio.*transposição.*capotraste/i);
  expect(report.parts[0]!.checks.pitches).toMatchObject({ checked: 3, changed: 0 });
});

test("SM-47 · informa apenas o efeito aplicável quando a escrita está em som real", () => {
  const p = guitar();
  Object.assign(p.instruments[0]!, { writtenOffset: 0, writtenDiatonic: 0 });
  const warnings = readXml(writeXml(p).bytes).report.warnings.join(" ");
  expect(warnings).toMatch(/TAB.*Verovio.*capotraste/i);
  expect(warnings).not.toMatch(/transposição/i);
  p.instruments[0]!.capo = 0;
  Object.assign(p.score.parts[0]!.measures[0]!.voices[0]!.events[0]!, { midi: 60, extra: [64, 67] });
  expect(readXml(writeXml(p).bytes).report.warnings.join(" ")).not.toMatch(/Verovio/i);
});

test("SM-47 · a digitação divergente indica corda, casa e ambas as alturas em som real", () => {
  const raw = strFromU8(writeXml(guitar()).bytes).replace("<fret>10</fret>", "<fret>11</fret>");
  const { report, project } = readXml(strToU8(raw));
  expect(report.result.tabs).toBe(2);
  expect(report.warnings.join(" ")).toMatch(/c\. 1.*corda 4.*casa 11.*MIDI 63.*MIDI 62/i);
  expect(report.parts[0]!.issues).toContainEqual(expect.objectContaining({
    field: "tabs", measure: 1, source: "3", result: "2",
  }));
  expect(project.score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({ midi: 62 });
});

test.each(["musicxml", "mxl"] as const)("SM-47 · diagnostica a leitura em degrau sem modificar a curva de %s", target => {
  const p = ramp();
  const output = writeXml(p, target);
  const { report, project } = readXml(output.bytes);
  for (const list of [output.warnings, report.warnings]) {
    expect(list.join(" ")).toMatch(/c\. 2.*gradual.*Verovio.*de uma vez/i);
  }
  expect(timing(project).tempos).toEqual(timing(p).tempos);
  expect(report.losses).toEqual([]);
});

test.each(["sem referências", "sem destino", "indicação invertida"])(
  "SM-46 · texto de andamento %s não pode virar uma curva silenciosa", change => {
    const raw = strFromU8(writeXml(ramp()).bytes);
    const xml = change === "sem referências" ? raw.replace(/ id="SMgradual-[^"]+"/g, "") :
      change === "sem destino" ? raw.replace(/ id="SMgradual-[^"]+-end"/, "") :
        raw.replace("<words>rit.</words>", "<words>accel.</words>");
    expect(xml).not.toBe(raw);
    const { project, report } = readXml(strToU8(xml));
    const bar = project.score.parts[0]!.measures[1]!;
    expect(bar.tempoTo).toBeUndefined();
    expect(bar.voices[0]!.events[0]!.text).toBe(change === "indicação invertida" ? "accel." : "rit.");
    expect(report.warnings.join(" ")).toMatch(/c\. 2.*gradual.*texto/i);
  },
);
