import { expect, test } from "vitest";
import { parseProject } from "../../src/core/archive";
import { profile } from "../../src/core/instruments/profile";
import { positions, validateTab } from "../../src/core/instruments/tab";
import { collectAttacks } from "../../src/core/ties";
import type { MusicEvent } from "../../src/core/model";
import { fitTab, tunePart } from "../../src/web/ensemble/formation";
import { updateTuning } from "../../src/web/ensemble/Players";
import { createScore, instrumentFor, writeAt } from "../../src/web/music";

type Note = Extract<MusicEvent, { kind: "note" }>;
function chord(midi: number, extra: number[]): Note {
  return { kind: "note", id: "acorde", midi, extra, start: [0, 1], duration: [1, 4] };
}

function exercise(midi: number, extra: number[]) {
  const p = createScore("Cordas", "guitar", 1);
  const part = p.score.parts[0]!;
  const v = part.measures[0]!.voices[0]!;
  writeAt(v, [0, 1], [1, 4], midi);
  const note = v.events[0]!;
  if (note.kind !== "note") throw new Error("Nota ausente.");
  if (extra.length) note.extra = extra;
  const pos = { voiceId: v.id, ids: [note.id], start: note.start };
  const data = new FormData();
  instrumentFor(p, part.id).strings!.forEach((pitch, i) => data.set("tuning-" + (i + 1), String(pitch)));
  data.set("capo", "0");
  data.set("retune", "pitch");
  return { p, note, pos, id: part.id, data };
}

test("M07 reserva a única corda capaz de executar a altura adicional aguda", () => {
  const instrument = profile("guitar");
  const note = chord(64, [80]);
  fitTab(instrument, note);
  expect(note.tab).toEqual({ string: 2, fret: 5 });
  expect(note.extraTabs).toEqual([{ string: 1, fret: 16 }]);
  expect(collectAttacks([note]).map(attack => attack.midi)).toEqual([64, 80]);
});

test("M07 a primeira altura automática não ocupa a corda escolhida pelo músico para a segunda", () => {
  const instrument = profile("guitar");
  const note = chord(64, [67]);
  note.extraTabs = [{ string: 1, fret: 3 }];
  fitTab(instrument, note);
  expect(note.tab).toEqual({ string: 2, fret: 5 });
  expect(note.extraTabs).toEqual([{ string: 1, fret: 3 }]);
  note.midi++;
  fitTab(instrument, note);
  expect(note.tab).toEqual({ string: 2, fret: 6 });
  expect(note.extraTabs).toEqual([{ string: 1, fret: 3 }]);
});

test("M07 encontra todas as distribuições possíveis numa pequena afinação reentrante", () => {
  const inst = { ...profile("guitar"), strings: [52, 55, 48], frets: 5 };
  const pitches = [48, 50, 52, 53, 55, 57, 60];
  for (const a of pitches) for (const b of pitches) for (const c of pitches) {
    const note = chord(a, [b, c]);
    const [first, second, third] = [a, b, c].map(midi => positions(inst, midi));
    const possible = first!.some(i => second!.some(j => j.string !== i.string &&
      third!.some(k => k.string !== i.string && k.string !== j.string)));
    fitTab(inst, note);
    validateTab(inst, note);
    const actual = [note.tab, ...(note.extraTabs ?? [])].filter(Boolean);
    expect(actual.length === 3, [a, b, c].join(", ")).toBe(possible);
    const before = structuredClone(note);
    fitTab(inst, note);
    expect(note).toEqual(before);
  }
});

for (const mode of ["pitch", "position"] as const) {
  test("M07 impede afinação parcial quando uma altura adicional é impossível · " + mode, () => {
    const { p, id } = exercise(60, [110]);
    const before = structuredClone(p);
    expect(() => tunePart(p, id, [64, 59, 55, 50, 45, 38], 0, mode)).toThrow(/compasso 1/i);
    expect(p).toEqual(before);
  });
}

test("M07 conservar a altura com posição automática permite trocar de corda ao subir o capo", () => {
  const { p, note, pos, id, data } = exercise(64, []);
  note.tab = { string: 1, fret: 0 };
  data.set("pos-0", "0");
  data.set("capo", "2");
  updateTuning(p, pos, id, data);
  expect(note).toMatchObject({ midi: 64, tab: { string: 2, fret: 3 } });
  expect(parseProject(p)).toEqual(p);
});

test("M07 o conflito entre posições manuais não apaga nenhuma escolha", () => {
  const { p, note, pos, id, data } = exercise(60, [64]);
  note.tab = { string: 3, fret: 5 };
  note.extraTabs = [{ string: 1, fret: 0 }];
  data.set("pos-0", "2");
  data.set("pos-1", "2");
  const before = structuredClone(p);
  expect(() => updateTuning(p, pos, id, data)).toThrow(/corda 2/i);
  expect(p).toEqual(before);
});

test("M07 mudar só a digitação mantém o perfil e não cria outro instrumento", () => {
  const { p, note, pos, id, data } = exercise(60, [64]);
  const original = structuredClone(p.instruments);
  data.set("pos-0", "3");
  data.set("pos-1", "2");
  updateTuning(p, pos, id, data);
  expect(note).toMatchObject({ tab: { string: 3, fret: 5 }, extraTabs: [{ string: 2, fret: 5 }] });
  expect(p.instruments).toEqual(original);
  expect(parseProject(p)).toEqual(p);
});

test("M07 identifica a corda e o compasso antes de rejeitar uma afinação impossível", () => {
  const { p, note, pos, id, data } = exercise(60, [40]);
  note.tab = { string: 3, fret: 5 };
  note.extraTabs = [{ string: 6, fret: 0 }];
  data.set("pos-0", "3");
  data.set("pos-1", "6");
  data.set("tuning-6", "42");
  const before = structuredClone(p);
  expect(() => updateTuning(p, pos, id, data)).toThrow(/compasso 1.*corda 6/i);
  expect(p).toEqual(before);
});
