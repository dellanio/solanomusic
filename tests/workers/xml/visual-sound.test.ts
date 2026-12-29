import { strFromU8, strToU8 } from "fflate";
import { expect, test } from "vitest";
import { writeXml } from "../../../src/workers/export/xml";
import { readXml } from "../../../src/workers/import/xml";
import { guitar } from "./controls";
import { attributes, bundle, measure, score } from "./samples";

const note = "<note><pitch><step>D</step><octave>4</octave></pitch><duration>12</duration></note>";
const words = "<direction><direction-type><words>lembrete</words></direction-type>";
const sound = '<sound tempo="127" fine="yes">';
const visual = "<offset>12</offset>";
const joint = '<offset sound="yes">12</offset>';

// O deslocamento de impressão não desloca a execução por padrão.
// O deslocamento de sound tem precedência sobre o de direction.
test.each([
  { label: "padrão", offset: visual, override: "", written: 1, played: 0 },
  { label: "só impressão", offset: '<offset sound="no">12</offset>', override: "", written: 1, played: 0 },
  { label: "conjunto", offset: joint, override: "", written: 1, played: 1 },
  { label: "som no início", offset: joint, override: "<offset>0</offset>", written: 1, played: 0 },
  { label: "som no meio", offset: "", override: visual, written: 0, played: 1 },
])("SM-46/49 · âncoras independentes de texto, salto e andamento ($label)", ({ offset, override, written, played }) => {
  const direction = words + offset + sound + override + "</sound></direction>";
  const xml = score(measure(attributes + direction + note + note));
  for (const bytes of [xml, bundle(xml)]) {
    const { project, report } = readXml(bytes);
    const bar = project.score.parts[0]!.measures[0]!;
    const events = bar.voices[0]!.events;
    expect(bar.bpm).toBe(played ? undefined : 127);
    expect(events[written]!.text).toBe("lembrete");
    expect(events[played]!.marks).toContain("fine");
    expect(events[1 - played]!.marks ?? []).not.toContain("fine");
    expect(report.parts[0]!.checks.directions).toEqual({ checked: 2, changed: 0 });
    expect(report.warnings.join(" ")).not.toMatch(/sem equivalente.*offset/i);
    if (played) expect(report.warnings.join(" ")).toMatch(/c\. 1.*meio do compasso/i);
    const copy = readXml(writeXml(project, "mxl").bytes).project.score.parts[0]!.measures[0]!;
    expect(copy.voices[0]!.events[written]!.text).toBe("lembrete");
    expect(copy.voices[0]!.events[played]!.marks).toContain("fine");
  }
});

test("SM-46 · deslocamento negativo do som alcança o início mesmo com texto na segunda nota", () => {
  const direction = words + sound + "<offset>-12</offset></sound></direction>";
  const { project } = readXml(score(measure(attributes + note + direction + note)));
  const bar = project.score.parts[0]!.measures[0]!;
  expect(bar.bpm).toBe(127);
  expect(bar.voices[0]!.events[0]!.marks).toContain("fine");
  expect(bar.voices[0]!.events[1]!.text).toBe("lembrete");
});

test.each([
  visual + visual,
  "<voice>1</voice><voice>2</voice>",
  "<staff>1</staff><staff>2</staff>",
  '<sound tempo="100"/><sound tempo="90"/>',
  sound + visual + visual + "</sound>",
])("SM-46 · não adivinhar a âncora de direção ambígua (%s)", duplicate => {
  const xml = score(measure(attributes + words + duplicate + "</direction>" + note + note));
  expect(() => readXml(xml)).toThrow(expect.objectContaining({ status: 422 }));
});

const tab = "<clef><sign>TAB</sign><line>5</line></clef>";
test.each(["", "<staff-details><staff-lines>6</staff-lines></staff-details>"])(
  "SM-47 · TAB sem afinação nem posições precisa de revisão sem inventar perdas (%s)", detail => {
    const attrs = attributes.replace("</attributes>", tab + detail + "</attributes>");
    const { project, report } = readXml(score(measure(attrs + note + note)));
    expect(report.warnings.join(" ")).toMatch(/c\. 1.*TAB.*afinação.*Sol/i);
    expect(project.instruments[0]!.strings).toBeUndefined();
    expect(project.score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({ midi: 62 });
    expect(report.losses).toEqual([]);
    expect(report.source.tabs).toBe(0);
  },
);

test("SM-47 · a afinação pode estar depois da clave TAB em outro bloco de atributos", () => {
  const xml = strFromU8(writeXml(guitar()).bytes).replace(/<clef>.*?<\/clef>/, tab + "</attributes><attributes>");
  const { report, project } = readXml(strToU8(xml));
  expect(report.warnings.join(" ")).not.toMatch(/sem afinação/i);
  expect(project.instruments[0]!.strings).toEqual(guitar().instruments[0]!.strings);
  expect(report.result.tabs).toBe(3);
});

test("SM-46 · sem andamento sonoro definido, considerar a posição do metrônomo escrito", () => {
  const direction = "<direction><direction-type><metronome><beat-unit>half</beat-unit><per-minute>60</per-minute>" +
    "</metronome></direction-type><offset>-12</offset><sound tempo=\"0\"/></direction>";
  const { project, report } = readXml(score(measure(attributes + note + direction + note)));
  expect(project.score.parts[0]!.measures[0]).toMatchObject({ bpm: 60, tempoUnit: [1, 2] });
  expect(report.warnings.join(" ")).toMatch(/metrônomo escrito/i);
});

test.each([["segno", "1"], ["coda", "2"]])(
  "SM-46 · um único alvo %s com desenho deslocado não cria um segundo destino para o salto", (sign, token) => {
    const direction = "<direction><direction-type><" + sign + "/></direction-type>" + visual +
      "<sound " + sign + '="' + token + '"/></direction>';
    const { project, report } = readXml(score(measure(attributes + direction + note + note)));
    const events = project.score.parts[0]!.measures[0]!.voices[0]!.events;
    expect(events[0]!.marks).toContain(sign);
    expect(events[1]!.marks ?? []).not.toContain(sign);
    expect(report.warnings.join(" ")).toMatch(/c\. 1.*escrita e som.*posições diferentes/i);
    const xml = strFromU8(writeXml(project).bytes);
    expect(xml.split("<" + sign + "/>")).toHaveLength(2);
  },
);
