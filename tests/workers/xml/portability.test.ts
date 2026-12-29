import { strFromU8, strToU8 } from "fflate";
import { expect, test } from "vitest";
import { writeXml } from "../../../src/workers/export/xml";
import { readXml } from "../../../src/workers/import/xml";
import { drums, ensemble, guitar } from "./controls";
import { attributes, bundle, header, measure, plain, rest, score } from "./samples";

function half(ties = "") {
  return "<note><pitch><step>C</step><octave>4</octave></pitch><duration>12</duration>" + ties + "</note>";
}

const start = '<tie type="start"/>';
const stop = '<tie type="stop"/>';

test.each(["musicxml", "mxl"] as const)("SM-46 · uma ponta isolada não deve suprimir um ataque em %s", target => {
  const raw = score(measure(attributes + half(start) + half()) + measure(half() + half(stop), 2));
  const { project, report } = readXml(target === "mxl" ? bundle(raw) : raw);
  expect(report.source.ties).toBe(1);
  expect(report.result.ties).toBe(0);
  expect(report.losses.join(" ")).toMatch(/ligadura/i);
  expect(report.warnings.join(" ")).toMatch(/c\. 1.*ligadura.*fim/i);
  expect(report.warnings.join(" ")).toMatch(/c\. 2.*ligadura.*início/i);
  const events = project.score.parts[0]!.measures.flatMap(m => m.voices[0]!.events);
  expect(events.filter(e => e.marks?.includes("tie"))).toEqual([]);
});

test("SM-46 · uma cadeia de três alturas aceita a continuação na barra e o fim explícito", () => {
  const raw = score(measure(attributes + half(start) + half(stop + start)) + measure(half(stop) + half(), 2));
  const { project, report } = readXml(raw);
  expect(report.warnings.join(" ")).not.toMatch(/ligadura/i);
  expect(report.result.ties).toBe(2);
  expect(readXml(writeXml(project, "mxl").bytes).report.result.ties).toBe(2);
});

test("SM-46 · alerta sobre ligadura por passagem e ressonância sem equivalente", () => {
  const first = half('<tie type="start" time-only="1"/>');
  const second = half(stop + '<notations><tied type="let-ring"/></notations>');
  const { report } = readXml(score(measure(attributes + first + second)));
  expect(report.warnings.join(" ")).toMatch(/c\. 1.*ligadura.*passage(?:m|ns)\b/i);
  expect(report.warnings.join(" ")).toMatch(/c\. 1.*ressonância/i);
});

test.each(["musicxml", "mxl"] as const)("SM-49 · conserva a abreviação da parte e distingue o nome local da voz em %s", target => {
  const p = readXml(plain).project;
  p.instruments[0]!.abbr = "V. & fl.";
  p.score.parts[0]!.measures[0]!.voices[0]!.name = "Segunda voz";
  const { bytes, warnings } = writeXml(p, target);
  expect(readXml(bytes).project.instruments[0]!.abbr).toBe("V. & fl.");
  expect(warnings.join(" ")).toMatch(/c\. 1.*nome.*voz/i);
});

test("SM-47 · conserva a parte se a abreviação ultrapassa o limite e indica o agrupamento de origem", () => {
  const grouped = header.replace("<score-part ", '<part-group type="start"><group-name>Grupo</group-name></part-group><score-part ')
    .replace("</score-part>", "<part-abbreviation>" + "A".repeat(41) + '</part-abbreviation></score-part><part-group type="stop"/>');
  const { report, project } = readXml(strToU8(strFromU8(plain).replace(header, grouped)));
  expect(project.instruments[0]!.name).toBe("Teste & revisão");
  expect(project.instruments[0]!.abbr).toBeUndefined();
  expect(report.warnings.join(" ")).toMatch(/abreviação/i);
  expect(report.warnings.join(" ")).toMatch(/grupo.*partes/i);
});

test("SM-47 · indica timbre local, haste oculta e alteração na apresentação do acidente", () => {
  const command = '<sound><midi-instrument id="I"><midi-program>41</midi-program></midi-instrument></sound>';
  const music = half('<accidental parentheses="yes">natural</accidental><stem>none</stem>') + half();
  const xml = strFromU8(score(measure(attributes + command + music)))
    .replace("</score-part>", '<score-instrument id="I"><instrument-name>Voz</instrument-name></score-instrument></score-part>');
  const { report } = readXml(strToU8(xml));
  expect(report.warnings.join(" ")).toMatch(/c\. 1.*timbre/i);
  expect(report.warnings.join(" ")).toMatch(/c\. 1.*haste/i);
  expect(report.warnings.join(" ")).toMatch(/c\. 1.*acidente/i);
});

test("SM-46 · capotraste alterado não pode trocar a afinação das notas já lidas", () => {
  const initial = strFromU8(writeXml(guitar()).bytes);
  const change = "<attributes><staff-details><capo>3</capo></staff-details></attributes>";
  const input = strToU8(initial.replace("</part>", measure(change + rest.replace("24", "4"), 2) + "</part>"));
  expect(() => readXml(input)).toThrow(/c\. 2.*capotraste/i);
});

test("SM-49 · identifica as configurações de entrada do kit que não viajam com os ataques", () => {
  const p = drums();
  const kit = p.instruments[0]!.kit!;
  const key = Array.from({ length: 128 }, (_, i) => i).find(i => !kit.some(h => i === (h.input ?? h.midi)));
  Object.assign(kit[0]!, { input: key, voice: 2, stem: "down" });
  const output = writeXml(p, "mxl");
  expect(readXml(output.bytes).report.result.percussion).toBe(5);
  expect(output.warnings.join(" ")).toMatch(/entrada.*golpes|mapa.*entrada/i);
});

test("SM-49 · alerta se outro editor remover as referências necessárias à troca de pauta", () => {
  const p = ensemble();
  const piano = p.score.parts[3]!;
  Object.assign(piano.measures[0]!.voices[0]!.events[0]!, { crossStaff: true });
  const { bytes, warnings } = writeXml(p);
  expect(warnings.join(" ")).toMatch(/c\. 1.*troca de pauta.*identificadores/i);
  expect(readXml(bytes).project.score.parts[3]!.measures[0]!.voices[0]!.events[0])
    .toMatchObject({ crossStaff: true });
});
