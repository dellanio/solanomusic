import { expect, test } from "vitest";
import { audioPlan } from "../../../src/core/play/plan";
import { midiBytes } from "../../../src/core/play/midi";
import { reference } from "../../workers/audio/sample";
import { messages } from "./sample";

test("exporta a parte pedida e mantém os ritornelos anotados nas demais", () => {
  const p = reference(4);
  const bars = p.score.parts[0]!.measures;
  bars[1]!.bar = "repeatStart";
  bars[2]!.bar = "repeatEnd";
  const options = { parts: ["p1"], linear: false };
  const tracks = messages(midiBytes(p, options));
  expect(tracks).toHaveLength(2);
  expect(tracks[1]!.filter(e => e.status === 144)).toHaveLength(6);
  const plan = audioPlan(p, options);
  expect(plan.notes.map(n => n.partId)).toEqual(["p1", "p1", "p1", "p1", "p1", "p1"]);
  expect(plan.seconds).toBe(15);
});

test("o trecho inclusivo A–B preserva suas repetições e a opção linear", () => {
  const p = reference(4);
  const bars = p.score.parts[0]!.measures;
  bars[1]!.bar = "repeatStart";
  bars[2]!.bar = "repeatEnd";
  const options = { startMeasure: 1, endMeasure: 2, linear: false };
  expect(audioPlan(p, options).seconds).toBe(10);
  expect(messages(midiBytes(p, options))[0]!.at(-1)!.tick).toBe(15360);
  expect(audioPlan(p, { ...options, linear: true }).seconds).toBe(5);
});

test("o fim de trecho ignorado por salto pede escolha linear", () => {
  const p = reference(4);
  const bars = p.score.parts[0]!.measures;
  bars[1]!.voices[0]!.events[0]!.marks = ["toCoda"];
  bars[3]!.voices[0]!.events[0]!.marks = ["coda"];
  const options = { startMeasure: 0, endMeasure: 2, linear: false };
  expect(() => audioPlan(p, options)).toThrow(/compasso 3.*linear/i);
  expect(() => midiBytes(p, options)).toThrow(/compasso 3.*linear/i);
  expect(audioPlan(p, { ...options, linear: true }).seconds).toBe(7.5);
});

test("parte inexistente ou intervalo invertido não gera uma saída diferente do pedido", () => {
  const p = reference(3);
  const missing = { parts: ["p0", "inexistente"], linear: false };
  expect(() => midiBytes(p, missing)).toThrow(/parte/i);
  expect(() => audioPlan(p, missing)).toThrow(/parte/i);
  const invalid = { startMeasure: 2, endMeasure: 1 };
  expect(() => audioPlan(p, invalid)).toThrow(/compasso/i);
});
