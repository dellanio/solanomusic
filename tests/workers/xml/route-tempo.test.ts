import { strFromU8 } from "fflate";
import { expect, test } from "vitest";
import { expandRoute } from "../../../src/core/play/route";
import { timing } from "../../../src/core/play/timeline";
import { writeXml } from "../../../src/workers/export/xml";
import { readXml } from "../../../src/workers/import/xml";
import { example, signs } from "../../core/play/sample";
import { attributes, measure, rest, score } from "./samples";

test("colcheia pontuada tem unidade própria mesmo quando não há sound", () => {
  const mark = "<direction><direction-type><metronome><beat-unit>eighth</beat-unit><beat-unit-dot/>" +
    "<per-minute>80</per-minute></metronome></direction-type></direction>";
  const r = readXml(score(measure(attributes + mark + rest)));
  expect(r.project.score.parts[0]!.measures[0]).toMatchObject({ bpm: 80, tempoUnit: [3, 16] });
  expect(timing(r.project).tempos).toEqual([{ at: 0, bpm: 60 }]);
});

test("preserva unidade escrita, andamento real e alvo da variação, avisando sobre leitores externos", () => {
  const { p, measures } = example(2);
  Object.assign(p.layouts, { bpm: 80, tempoUnit: [3, 8] });
  Object.assign(measures[1]!, { bpm: 60, tempoUnit: [1, 2], tempoTo: 40 });
  const { bytes, warnings } = writeXml(p);
  const xml = strFromU8(bytes);
  expect(xml).toContain("<beat-unit>quarter</beat-unit><beat-unit-dot/><per-minute>80</per-minute>");
  expect(xml).toContain('<sound tempo="120"/>');
  expect(warnings.join(" ")).toMatch(/c\. 2.*gradual/i);
  const reopened = readXml(writeXml(p, "mxl").bytes);
  expect(reopened.project.layouts).toMatchObject({ bpm: 80, tempoUnit: [3, 8] });
  expect(reopened.project.score.parts[0]!.measures[1]).toMatchObject({ bpm: 60, tempoUnit: [1, 2], tempoTo: 40 });
  expect(timing(reopened.project).tempos).toEqual(timing(p).tempos);
});

test("M10 · casas, Segno, D.S. e Coda mantêm a mesma ordem ao circular entre XML e MXL", () => {
  const { p, measures: m } = example(9);
  m[0]!.bar = "repeatStart";
  signs(m[1]!, "volta1");
  m[2]!.bar = "repeatEnd";
  signs(m[3]!, "volta2");
  signs(m[4]!, "segno");
  signs(m[5]!, "toCoda");
  signs(m[6]!, "ds");
  signs(m[8]!, "coda");
  const xml = strFromU8(writeXml(p).bytes);
  expect(xml).toContain('<ending number="1" type="start"/>');
  expect(xml).toContain('<ending number="1" type="stop"/>');
  expect(xml).toContain('<ending number="2" type="start"/>');
  const segno = xml.match(/<sound segno="([^"]+)"/)?.[1];
  const coda = xml.match(/<sound coda="([^"]+)"/)?.[1];
  expect(segno).toBeTruthy();
  expect(coda).toBeTruthy();
  expect(segno).not.toEqual(coda);
  expect(xml).toContain('dalsegno="' + segno + '"');
  expect(xml).toContain('tocoda="' + coda + '"');
  const reopened = readXml(writeXml(p, "mxl").bytes);
  expect(expandRoute(reopened.project.score)).toEqual([0, 1, 2, 0, 3, 4, 5, 6, 4, 5, 8]);
});
