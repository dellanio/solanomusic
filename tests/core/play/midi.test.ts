import { expect, test } from "vitest";
import { midiBytes } from "../../../src/web/playback";
import { example, messages, signs } from "./sample";

test("I08: o andamento retorna ao valor escrito e cada nota termina antes de trocar o timbre", () => {
  const { p, measures: m } = example(2);
  p.layouts.bpm = 120;
  Object.assign(p.instruments[0]!, { program: 41 });
  Object.assign(m[1]!, { bpm: 60, bar: "repeatEnd" });
  signs(m[1]!, "program:72", "ff");
  const [conductor, track] = messages(midiBytes(p));
  expect(conductor!.filter(e => e.type === 81).map(e => [e.tick, ...e.data])).toEqual([
    [0, 7, 161, 32], [3840, 15, 66, 64], [7680, 7, 161, 32], [11520, 15, 66, 64],
  ]);
  expect(track!.filter(e => e.status === 192).map(e => [e.tick, ...e.data])).toEqual([
    [0, 41], [3840, 72], [7680, 41], [11520, 72],
  ]);
  expect(track!.filter(e => e.tick === 3840).map(e => e.status)).toEqual([128, 192, 144]);
  expect(track!.filter(e => e.status === 144).map(e => e.data[1])).toEqual([77, 105, 77, 105]);
});

test("duas mãos e vozes simultâneas têm canais independentes na mesma faixa", () => {
  const { p, part, measures } = example(1);
  const bar = measures[0]!;
  const left = structuredClone(bar);
  left.id = "esquerda";
  left.voices[0]!.id = "ve";
  Object.assign(left.voices[0]!.events[0]!, { id: "ne", midi: 48 });
  Object.assign(part, { staves: [{ id: "staff2", measures: [left] }] });
  bar.voices.push({ id: "segunda", events: [
    { kind: "note", id: "unissono", midi: 60, start: [0, 1], duration: [1, 1], marks: ["staccato"] },
  ] });
  const tracks = messages(midiBytes(p));
  expect(tracks).toHaveLength(2);
  expect(tracks[1]!.filter(e => e.status >> 4 === 9).map(e => [e.status, e.data[0]])).toEqual([
    [144, 60], [145, 60], [146, 48],
  ]);
  expect(tracks[1]!.filter(e => e.status >> 4 === 8).map(e => [e.tick, e.status])).toEqual([
    [1920, 129], [3840, 128], [3840, 130],
  ]);
});

test("um perfil percussivo pessoal usa canal 10 e mantém a chave do golpe", () => {
  const { p, measures } = example(1);
  Object.assign(p.instruments[0]!, { percussion: true });
  Object.assign(measures[0]!.voices[0]!.events[0]!, { midi: 42, hit: "chimbal" });
  const track = messages(midiBytes(p))[1]!;
  expect(track.filter(e => e.status !== 255).map(e => [e.status, e.data[0]])).toEqual([[153, 42], [137, 42]]);
});

test("andamentos conflitantes entre pautas não geram um arquivo ambíguo", () => {
  const { p, part, measures } = example(1);
  const left = structuredClone(measures[0]!);
  left.id = "esquerda";
  left.voices[0]!.id = "ve";
  left.voices[0]!.events[0]!.id = "ne";
  Object.assign(left, { bpm: 75 });
  Object.assign(measures[0]!, { bpm: 105 });
  Object.assign(part, { staves: [{ id: "staff2", measures: [left] }] });
  expect(() => midiBytes(p)).toThrow(/compasso 1.*andamento/i);
});
