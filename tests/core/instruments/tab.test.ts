import { expect, test } from "vitest";
import { readProject, writeProject } from "../../../src/core/archive";
import ensemble from "../../fixtures/ensemble.json";

const modules = import.meta.glob<Record<string, any>>("../../../src/core/instruments/*.ts", { eager: true });
const api = modules["../../../src/core/instruments/tab.ts"];
const guitar = () => ({
  id: "guitar", name: "Violão", writtenOffset: 12,
  strings: [64, 59, 55, 50, 45, 40], frets: 19, capo: 0,
});

function note(fret: number) {
  return { id: "n0", kind: "note" as const, midi: 40 + fret, tab: { string: 6, fret },
    start: [0, 1] as const, duration: [1, 1] as const };
}

test("SM-37 mantém a casa da sexta corda e altera só a altura do evento vinculado", () => {
  const g = guitar(), notes = [note(3), { id: "outra", midi: 64, tab: { string: 1, fret: 0 } }];
  api?.retune(g, notes, 6, 38, "position");
  expect(notes).toEqual([{ ...note(3), midi: 41 }, { id: "outra", midi: 64, tab: { string: 1, fret: 0 } }]);
  expect(g.strings).toEqual([64, 59, 55, 50, 45, 38]);
});

test("M07 mantém o som e a corda escolhida quando a casa muda", () => {
  const g = guitar(), n = note(3);
  api?.retune(g, [n], 6, 38, "pitch");
  expect(n).toMatchObject({ midi: 43, tab: { string: 6, fret: 5 } });
  expect(api?.tabPitch(g, n.tab)).toBe(43);
});

test("uma posição impossível cancela a troca em todas as notas da corda", () => {
  const g = guitar(), notes = [note(3), { ...note(0), id: "solta" }];
  const before = structuredClone({ g, notes });
  expect(() => api?.retune(g, notes, 6, 42, "pitch")).toThrow(/solta|impossível/i);
  expect({ g, notes }).toEqual(before);
});

test("capotraste usa casas relativas e respeita a última casa física", () => {
  const g = guitar(), n = note(3);
  api?.changeCapo(g, [n], 2, "pitch");
  expect(n).toMatchObject({ midi: 43, tab: { string: 6, fret: 1 } });
  expect(api?.tabPitch(g, { string: 6, fret: 17 })).toBe(59);
  expect(() => api?.tabPitch(g, { string: 6, fret: 18 })).toThrow();
  api?.changeCapo(g, [n], 3, "position");
  expect(n.midi).toBe(44);
});

test("a busca de posições aceita afinação reentrante e não altera a digitação", () => {
  const g = { ...guitar(), strings: [69, 64, 60, 67], frets: 12 };
  expect(api?.positions(g, 69)).toEqual([
    { string: 1, fret: 0 }, { string: 2, fret: 5 }, { string: 3, fret: 9 }, { string: 4, fret: 2 },
  ]);
  expect(api?.positions(g, 59)).toEqual([]);
  expect(() => api?.tabPitch(g, { string: 5, fret: 0 })).toThrow();
  expect(() => api?.tabPitch(g, { string: 1, fret: 0.5 })).toThrow();
});

test("não gera alturas MIDI inválidas nem aceita números de corda fora da escala", () => {
  const g = guitar(), n = note(3);
  expect(() => api?.retune(g, [n], 6, 127, "position")).toThrow();
  expect(() => api?.retune(g, [n], 0, 38, "position")).toThrow();
  expect(() => api?.retune(g, [n], 6, 38.5, "position")).toThrow();
  expect(g).toEqual(guitar());
  expect(n).toEqual(note(3));
});

test("a TAB reabre sobre o mesmo evento da pauta, sem segunda nota", async () => {
  const g = guitar(), n = note(0);
  api?.setTab(g, n, { string: 2, fret: 1 });
  expect(n.midi).toBe(60);
  const project = structuredClone(ensemble);
  project.instruments[0] = g;
  const part = project.score.parts[0]!;
  part.instrumentId = g.id;
  part.measures[0]!.voices[0]!.events[0] = { ...n, start: [0, 1], duration: [1, 1] };
  const reopened = await readProject(await writeProject(project));
  if (reopened.status !== "ok") throw new Error("Projeto incompatível.");
  expect(reopened.project.score.parts[0]!.measures[0]!.voices[0]!.events).toEqual([n]);
});
