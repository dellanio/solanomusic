import { expect, test } from "vitest";
import { midiBytes } from "../../../src/web/playback";
import { example, messages, signs } from "./sample";

function attacks(bytes: Uint8Array) {
  return messages(bytes).slice(1).map(track =>
    track.filter(e => e.status >> 4 === 9).map(e => e.data[0]),
  );
}

test("M10: as duas casas e o D.S. al Coda dirigem o conjunto inteiro", () => {
  const { p, part, measures: m } = example(8);
  const second = structuredClone(part);
  second.id = "parte2";
  for (const bar of second.measures) {
    bar.id += "-2";
    bar.voices[0]!.id += "-2";
    bar.voices[0]!.events[0]!.id += "-2";
  }
  p.score.parts.push(second);
  m[1]!.bar = "repeatStart";
  m[2]!.bar = "repeatEnd";
  signs(m[2]!, "volta1");
  signs(m[3]!, "volta2");
  signs(second.measures[4]!, "segno");
  signs(m[5]!, "toCoda");
  signs(second.measures[6]!, "ds");
  signs(m[7]!, "coda");
  const expected = [60, 61, 62, 61, 63, 64, 65, 66, 64, 65, 67];
  expect(attacks(midiBytes(p))).toEqual([expected, expected]);
});

test("Fine encerra a volta do D.C., sem repetir indefinidamente", () => {
  const { p, measures: m } = example(3);
  signs(m[1]!, "fine");
  signs(m[2]!, "dc");
  expect(attacks(midiBytes(p))).toEqual([[60, 61, 62, 60, 61]]);
});

test("a casa começa antes da barra de retorno e pode ocupar vários compassos", () => {
  const { p, measures: m } = example(5);
  signs(m[1]!, "volta1");
  m[2]!.bar = "repeatEnd";
  signs(m[3]!, "volta2");
  expect(attacks(midiBytes(p))).toEqual([[60, 61, 62, 60, 63, 64]]);
});

test("ritornelos aninhados retomam o trecho interno na segunda passagem", () => {
  const { p, measures: m } = example(4);
  m[0]!.bar = m[1]!.bar = "repeatStart";
  m[2]!.bar = m[3]!.bar = "repeatEnd";
  expect(attacks(midiBytes(p))).toEqual([[60, 61, 62, 61, 62, 63, 60, 61, 62, 61, 62, 63]]);
});

test.each([["toCoda", "Coda"], ["ds", "Segno"]])(
  "M10: destino ausente de %s identifica o compasso de origem",
  (mark, target) => {
    const { p, measures } = example(3);
    signs(measures[1]!, mark);
    expect(() => midiBytes(p)).toThrow(new RegExp("compasso 2.*" + target, "i"));
  },
);

test("uma Coda anterior ao comando bloqueia o ciclo e permite ouvir em ordem linear", () => {
  const { p, measures } = example(3);
  signs(measures[0]!, "coda");
  signs(measures[1]!, "toCoda");
  expect(() => midiBytes(p)).toThrow(/compasso 2.*coda/i);
  const linear = midiBytes as (project: typeof p, options: { linear: boolean }) => Uint8Array;
  expect(attacks(linear(p, { linear: true }))).toEqual([[60, 61, 62]]);
});

test("não funde a ligadura através do salto de repetição", () => {
  const { p, measures } = example(3);
  for (const m of measures) Object.assign(m.voices[0]!.events[0]!, { midi: 60 });
  measures[1]!.bar = "repeatEnd";
  signs(measures[1]!, "tie");
  expect(attacks(midiBytes(p))).toEqual([[60, 60, 60, 60]]);
});

test("a barra dupla abre outro trecho mesmo dentro de um ritornelo externo", () => {
  const { p, measures: m } = example(6);
  m[0]!.bar = m[1]!.bar = "repeatStart";
  m[2]!.bar = "repeatBoth";
  m[4]!.bar = m[5]!.bar = "repeatEnd";
  const section = [60, 61, 62, 61, 62, 63, 64, 63, 64, 65];
  expect(attacks(midiBytes(p))).toEqual([[...section, ...section]]);
});

test("a segunda casa não herda timbre, andamento e dinâmica da primeira casa omitida", () => {
  const { p, measures: m } = example(3);
  p.layouts.bpm = 120;
  Object.assign(m[1]!, { bpm: 60, bar: "repeatEnd" });
  signs(m[1]!, "volta1", "program:72", "ff");
  signs(m[2]!, "volta2");
  const [conductor, track] = messages(midiBytes(p));
  expect(conductor!.filter(e => e.type === 81).map(e => e.tick)).toEqual([0, 3840, 7680]);
  expect(track!.filter(e => e.status === 192).map(e => e.data[0])).toEqual([0, 72, 0]);
  expect(track!.filter(e => e.status === 144).map(e => e.data[1])).toEqual([77, 105, 77, 77]);
});
