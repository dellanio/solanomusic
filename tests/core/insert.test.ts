import { expect, test } from "vitest";
import fixture from "../fixtures/empty-44.json";
import { erase, insert, setRestHidden } from "../../src/core/insert";
import { parseScore } from "../../src/core/model";

const score = parseScore(fixture);
const intent = { voiceId: "v2", id: "n1", start: [1, 2], duration: [1, 4], midi: 60 } as const;

test("M01: insere no tempo 3 preservando a voz 1 e o original", () => {
  const result = insert(score, intent);
  const voices = result.parts[0]!.measures[0]!.voices;
  expect(voices[1]!.events.map(e => [e.kind, e.start, e.duration])).toEqual([
    ["rest", [0, 1], [1, 2]],
    ["note", [1, 2], [1, 4]],
    ["rest", [3, 4], [1, 4]],
  ]);
  expect(voices[0]).toBe(score.parts[0]!.measures[0]!.voices[0]);
  expect(score).toEqual(fixture);
  expect(result.revision).toBe(1);
  expect(parseScore(result)).toEqual(result);
});

test("M03: apagar, ocultar e reexibir preserva o tempo sem duplicação", () => {
  const cleared = erase(insert(score, intent), "n1");
  const hidden = setRestHidden(cleared, "n1", true);
  const restored = setRestHidden(hidden, "n1", false);
  const voices = restored.parts[0]!.measures[0]!.voices;
  expect(hidden.parts[0]!.measures[0]!.voices[1]!.events[1]).toMatchObject({ hidden: true });
  expect(voices[1]!.events).toEqual(cleared.parts[0]!.measures[0]!.voices[1]!.events);
  expect(voices[0]).toEqual(fixture.parts[0]!.measures[0]!.voices[0]);
  expect(parseScore(restored)).toEqual(restored);
});

test("uma nova nota pode usar o início ou o fim exato de uma pausa", () => {
  const left = insert(score, { ...intent, start: [0, 1] });
  const both = insert(left, { ...intent, id: "n2", start: [3, 4] });
  expect(both.parts[0]!.measures[0]!.voices[1]!.events.map(e => e.kind))
    .toEqual(["note", "rest", "note"]);
});

test("recusa altura, duração, destino ou identificador inválido", () => {
  expect(() => insert(score, { ...intent, midi: 128 })).toThrow();
  expect(() => insert(score, { ...intent, duration: [0, 1] })).toThrow();
  expect(() => insert(score, { ...intent, duration: [3, 4] })).toThrow();
  expect(() => insert(score, { ...intent, voiceId: "ausente" })).toThrow();
  expect(() => insert(score, { ...intent, id: "r1" })).toThrow();
  const occupied = insert(score, intent);
  expect(() => insert(occupied, { ...intent, id: "n2" })).toThrow();
  expect(() => setRestHidden(occupied, "n1", true)).toThrow();
});

test("rejeita compassos incompletos, lacunas e IDs repetidos na leitura", () => {
  const bad = structuredClone(fixture);
  const first = bad.parts[0]!.measures[0]!.voices[0]!.events[0]!;
  first.duration = [1, 2];
  expect(() => parseScore(bad)).toThrow();
  first.start = [1, 2];
  expect(() => parseScore(bad)).toThrow();
  first.start = [0, 1];
  first.duration = [1, 1];
  first.id = "r2";
  expect(() => parseScore(bad)).toThrow();
});

test("substitui pausas adjacentes após apagar e impede cruzar notas", () => {
  const edited = insert(score, intent);
  const cleared = erase(edited, "n1");
  const half = { ...intent, id: "long", duration: [1, 2] } as const;
  const next = insert(cleared, half);
  expect(next.parts[0]!.measures[0]!.voices[1]!.events.map(e => e.kind)).toEqual(["rest", "note"]);
  expect(() => insert(edited, { ...half, start: [1, 4] })).toThrow();
});

test("o ID interno de uma pausa não restringe o identificador de entrada", () => {
  const full = insert(score, { ...intent, id: "a".repeat(128) });
  expect(parseScore(full)).toEqual(full);
  const other = insert(score, { ...intent, id: "n1:after", voiceId: "v1" });
  expect(insert(other, intent).revision).toBe(2);
});
