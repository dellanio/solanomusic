import { strFromU8, strToU8 } from "fflate";
import { expect, test } from "vitest";
import { parseProject } from "../../../src/core/archive";
import { midiBytes } from "../../../src/core/play/midi";
import { writeXml } from "../../../src/workers/export/xml";
import { readXml } from "../../../src/workers/import/xml";
import { example } from "../../core/play/sample";
import { attributes, measure, score } from "./samples";

function piano() {
  const { p, part, measures } = example(2);
  const low = part.staves![0]!.measures;
  for (const [i, bar] of low.entries()) {
    bar.voices = [{ id: "v-low-" + i, events: [
      { kind: "note", id: "n-low-" + i, start: [0, 1], duration: [1, 1], midi: 48 + i * 2 },
    ] }];
  }
  Object.assign(measures[0]!.voices[0]!.events[0]!, { midi: 72, marks: ["tie"] });
  Object.assign(measures[1]!.voices[0]!.events[0]!, {
    midi: 72, crossStaff: true, extra: [76], lyrics: ["Luz"], chord: "C", marks: ["ff"], text: "troca",
  });
  Object.assign(low[0]!.voices[0]!.events[0]!, { crossStaff: true, grace: [45], marks: ["acciaccatura"] });
  return parseProject(p);
}

test("SM-49 · voz lógica e pauta impressa são independentes nas duas direções da troca", () => {
  const p = piano();
  const xml = strFromU8(writeXml(p).bytes);
  const values = [...xml.matchAll(/<note\b[^>]*>[\s\S]*?<\/note>/g)].map(([note]) =>
    [note.match(/<voice>(\d+)<\/voice>/)?.[1], note.match(/<staff>(\d+)<\/staff>/)?.[1]]);
  expect(values).toEqual([["1", "1"], ["5", "1"], ["5", "1"], ["1", "2"], ["1", "2"], ["5", "2"]]);
});

test.each(["musicxml", "mxl"] as const)("SM-46 · a troca em %s preserva a ligadura e a voz do acorde", target => {
  const p = piano();
  const { project, report } = readXml(writeXml(p, target).bytes);
  const part = project.score.parts[0]!;
  expect(part.measures[1]!.voices[0]!.events[0]).toMatchObject({
    midi: 72, extra: [76], crossStaff: true, lyrics: ["Luz"], marks: expect.arrayContaining(["ff"]),
    chord: "C", text: "troca",
  });
  expect(part.measures[0]!.voices[0]!.events[0]!.marks).toContain("tie");
  expect(part.staves![0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({
    midi: 48, grace: [45], crossStaff: true,
  });
  expect(report.losses).toEqual([]);
  expect(report.source.voices).toBe(2);
  expect(midiBytes(project)).toEqual(midiBytes(p));
});

const data = attributes.replace("</attributes>", "<staves>2</staves></attributes>");
const note = (step: string, staff: number, duration: number, chord = "") =>
  "<note>" + chord + "<pitch><step>" + step + "</step><octave>4</octave></pitch>" +
  "<duration>" + duration + "</duration><voice>1</voice><staff>" + staff + "</staff></note>";

test("a distribuição escrita em outra pauta segue a mesma voz contínua e pede conferência", () => {
  const bytes = score(measure(data + note("C", 1, 12) + note("E", 2, 12)));
  const { project, report } = readXml(bytes);
  const events = project.score.parts[0]!.measures[0]!.voices[0]!.events;
  expect(events[1]).toMatchObject({ kind: "note", midi: 64, start: [1, 2], crossStaff: true });
  expect(report.warnings.join(" ")).toMatch(/voz.*pautas/i);
});

test("um recuo permite reutilizar o número de voz em outra pauta sem presumir uma troca", () => {
  const source = data + note("C", 1, 24) + "<backup><duration>24</duration></backup>" + note("E", 2, 24);
  const part = readXml(score(measure(source))).project.score.parts[0]!;
  const low = part.staves![0]!.measures[0]!.voices[0]!.events[0]!;
  expect(low).toMatchObject({ kind: "note", midi: 64, start: [0, 1] });
  expect(low).not.toHaveProperty("crossStaff");
});

test("um acorde dividido entre pautas preserva as alturas e avisa sobre a distribuição", () => {
  const bytes = score(measure(data + note("C", 1, 24) + note("E", 2, 24, "<chord/>")));
  const { project, report } = readXml(bytes);
  const event = project.score.parts[0]!.measures[0]!.voices[0]!.events[0]!;
  expect(event).toMatchObject({ kind: "note", midi: 60, extra: [64] });
  expect(report.warnings.join(" ")).toMatch(/acorde.*pautas/i);
});

test("uma referência de troca inconsistente não transfere nota de uma parte para outra", () => {
  const raw = strFromU8(writeXml(piano()).bytes);
  const changed = raw.replace(/(<note id="SMcross[^"]*">[\s\S]*?<staff>)1(<\/staff>)/, (_, start: string, end: string) => start + "2" + end);
  expect(changed).not.toBe(raw);
  const { report } = readXml(strToU8(changed));
  expect(report.warnings.join(" ")).toMatch(/troca.*pauta/i);
});
