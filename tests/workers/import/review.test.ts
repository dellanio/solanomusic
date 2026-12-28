import { expect, test } from "vitest";
import { parseProject } from "../../../src/core/archive";
import { writeXml } from "../../../src/workers/export/xml";
import { drums, ensemble, guitar, landmarks, ornaments, verses } from "../xml/controls";
import { readMidi } from "../../../src/workers/import/midi";
import { readXml } from "../../../src/workers/import/xml";
import { attributes, bundle, measure, ornament, score } from "../xml/samples";
import { hands } from "./review-midi";

test.each([ornament, bundle(ornament)])("SM-46/47 · a comparação localiza a tercina e o compasso seguinte", bytes => {
  const { report } = readXml(bytes);
  const one = { notes: 3, voices: 1, grace: 1, rests: 1 };
  const two = { notes: 1, voices: 1, grace: 0, rests: 0 };
  expect(report.parts[0]).toMatchObject({ measures: [
    { measure: 1, source: one, result: one, differences: 0 },
    { measure: 2, source: two, result: two, differences: 0 },
  ] });
});

test("SM-47/49 · conta a ligadura no início mesmo se terminar na próxima barra e localiza a falta de ligação", () => {
  const head = "<note><pitch><step>C</step><octave>4</octave></pitch><duration>24</duration>";
  const start = head + '<tie type="start"/></note>';
  const end = head + '<tie type="stop"/></note>';
  const { report } = readXml(score(measure(attributes + start) + measure(end, 2) + measure(start, 3)));
  expect(report.parts[0]).toMatchObject({ measures: [
    { source: { notes: 1, ties: 1 }, result: { notes: 1, ties: 1 }, differences: 0 },
    { source: { notes: 1, ties: 0 }, result: { notes: 1, ties: 0 }, differences: 0 },
    { source: { notes: 1, ties: 1 }, result: { notes: 1, ties: 0 }, differences: 1 },
  ] });
});

test("SM-47 · as diferenças por compasso sobrevivem ao limite de exemplos detalhados", () => {
  const short = "<note><rest/><duration>6</duration></note>";
  const bars = Array.from({ length: 20 }, (_, i) => measure((i ? "" : attributes) + short, i + 1));
  const { report } = readXml(score(bars.join("")));
  expect(report.parts[0]).toMatchObject({ omitted: 4,
    measures: Array.from({ length: 20 }, (_, i) => ({ measure: i + 1, differences: 1 })),
  });
});

test.each([0, 1] as const)("SM-48 · MIDI %i divide o piano mantendo a tercina, o baixo ligado e o canal 10", type => {
  const bytes = hands(type);
  const original = bytes.slice();
  const input = readMidi(bytes, 12, 60);
  const { project, tracks } = input;
  expect(project.score.parts).toHaveLength(2);
  const [piano, drum] = project.score.parts;
  expect(project.instruments[0]).toMatchObject({ grand: true });
  expect(project.instruments[1]).toMatchObject({ percussion: true });
  expect(tracks[type]!.parts).toMatchObject([{ channel: 1, splitAt: 60 }, { channel: 10 }]);
  expect(drum!.staves).toBeUndefined();
  expect(piano!.staves).toHaveLength(1);
  const bass = piano!.staves![0]!.measures;
  expect(bass[0]).toMatchObject({ clef: "bass", voices: [{ events: [{ midi: 48, marks: ["tie"] }] }] });
  expect(bass[1]!.voices[0]!.events[0]).toMatchObject({ midi: 48, duration: [1, 4] });
  const right = piano!.measures[0]!.voices[0]!.events.slice(0, 3);
  expect(right[0]!.tuplet).toBeTruthy();
  expect(right.every(e => e.kind === "note" && e.midi === 60 && e.tuplet === right[0]!.tuplet)).toBe(true);
  expect(project).toEqual(parseProject(project));
  expect(bytes).toEqual(original);
  expect(readMidi(bytes, 12).project.score.parts[0]!.staves).toBeUndefined();
  expect(readMidi(bytes, 12, 72).project.score.parts[0]!.staves).toBeUndefined();
});

test("SM-48 · distingue ataque movido, duração ajustada e continuação ligada sem novo ataque", () => {
  const { report } = readMidi(hands(0), 12, 60);
  expect(report).toMatchObject({
    attacks: { source: 7, result: 7 },
    parts: [
      {
        source: { notes: 5 }, result: { notes: 6, ties: 1 }, attacks: { source: 5, result: 5 },
        checks: {
          anchors: { checked: 5, changed: 1 }, durations: { checked: 5, changed: 1 },
          pitches: { checked: 5, changed: 0 },
        },
        measures: [
          { source: { notes: 5 }, result: { notes: 4 }, attacks: { source: 5, result: 4 } },
          { source: { notes: 0 }, result: { notes: 2 }, attacks: { source: 0, result: 1 } },
        ],
        issues: [
          { kind: "anchors", sourceMeasure: 1, measure: 2, staff: 1, source: "383", result: "384" },
          { kind: "durations", sourceMeasure: 1, measure: 2, staff: 1, source: "33", result: "32" },
        ],
      },
      { source: { percussion: 2 }, result: { percussion: 2 }, issues: [], attacks: { source: 2, result: 2 } },
    ],
  });
  expect(readMidi(hands(1, 384), 12, 60).report).toMatchObject({ parts: [{ issues: [] }, { issues: [] }] });
});

test.each([0, -1, 128, 59.5, NaN])("SM-48 · rejeita o corte inválido %s antes da cópia", splitAt => {
  expect(() => readMidi(hands(1), 12, splitAt)).toThrow(expect.objectContaining({ status: 422 }));
});

test.each(["musicxml", "mxl"] as const)("SM-49 · conferir cada parte e barra após exportar %s", format => {
  for (const fixture of [ornaments, verses, guitar, drums, ensemble, landmarks]) {
    const project = fixture();
    const { report } = readXml(writeXml(project, format).bytes);
    expect(report.parts).toHaveLength(project.score.parts.length);
    for (const [i, part] of report.parts.entries()) {
      expect(part.measures).toHaveLength(project.score.parts[i]!.measures.length);
      for (const bar of part.measures) {
        expect(bar.result).toEqual(bar.source);
        expect(bar.differences).toBe(0);
      }
    }
  }
});

test.each([0, 1] as const)("SM-48 · o SMF %i conserva sete ataques nas cinco grades e nos cortes de altura", type => {
  for (const grid of [8, 12, 16, 24, 32] as const) {
    for (const tick of [377, 383, 384, 385]) for (const cut of [undefined, 48, 49, 60, 61, 76]) {
      const { report, project } = readMidi(hands(type, tick), grid, cut);
      expect(report.attacks).toEqual({ source: 7, result: 7 });
      expect(!!project.score.parts[0]!.staves).toBe(cut === 49 || cut === 60);
      expect(project.score.parts[1]!.staves).toBeUndefined();
      for (const part of report.parts) {
        expect(part.checks.pitches.changed).toBe(0);
        for (const key of ["source", "result"] as const) {
          expect(part.measures.reduce((n, item) => n + item.attacks![key], 0)).toBe(part.attacks![key]);
        }
      }
    }
  }
});
