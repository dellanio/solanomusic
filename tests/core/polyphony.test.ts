import { expect, test } from "vitest";
import { parseProject, readProject, writeProject, type Project } from "../../src/core/archive";
import type { Measure, MusicEvent, Voice } from "../../src/core/model";
import { makeTriplet } from "../../src/core/region";
import { collectAttacks, connect } from "../../src/core/ties";
import { sum, type Fraction } from "../../src/core/time";
import { ensureVoice } from "../../src/core/voices";
import { createScore, writeAt } from "../../src/web/music";

type Place = { index: number; at: Fraction };
type Range = { staffId: string; from: Place; to: Place; voices: number[] };
type Action = { kind: "filter"; events: "all" | "notes" | "rests" | "hidden" } | { kind: "merge"; target: number };
type Position = { voiceId: string; start: Fraction; ids: string[] };
type Result = (Position & { kind: "filter"; notes: number; rests: number; hidden: number }) |
  (Position & { kind: "merge"; project: Project; moved: number; joined: number }) |
  { kind: "blocked"; conflicts: { index: number; voice: number; at: Fraction; reason: string }[] };
type API = { previewVoices: (p: Project, range: Range, action: Action) => Result };
const api = import.meta.glob<API>("../../src/core/polyphony.ts", { eager: true })["../../src/core/polyphony.ts"];
function preview(p: Project, range: Range, action: Action) {
  expect(api?.previewVoices).toBeTypeOf("function");
  return api!.previewVoices(p, range, action);
}

const at = (index: number, n = 0, d = 1): Place => ({ index, at: [n, d] });
const merge = { kind: "merge", target: 0 } as const;
const notes = { kind: "filter", events: "notes" } as const;
const selected = (p: Project, voices = [1], end = p.score.parts[0]!.measures.length - 1): Range =>
  ({ staffId: p.score.parts[0]!.id, voices, from: at(0), to: at(end, 1) });
function put(bar: Measure, index: number, time: Fraction, midi: number, duration: Fraction = [1, 4]) {
  const v = bar.voices[index]!;
  const id = writeAt(v, time, duration, midi);
  const e = v.events.find(item => item.id === id)!;
  if (e.kind !== "note") throw new Error("Nota de controle ausente.");
  return e;
}
const pitches = (e: MusicEvent) => e.kind === "note" ? [e.midi, ...(e.extra ?? [])] : [];
function attacks(voices: Voice[]) {
  return voices.flatMap(v => v.events.flatMap(e => pitches(e).map(pitch =>
    [e.start.join("/"), e.duration.join("/"), pitch].join(" · ")))).sort();
}
function blocked(p: Project, range = selected(p)) {
  const before = structuredClone(p);
  const result = preview(p, range, merge);
  expect(p).toEqual(before);
  expect(result).not.toHaveProperty("project");
  if (result.kind !== "blocked") throw new Error("A fusão precisa explicar o conflito.");
  expect(result.conflicts.length).toBeGreaterThan(0);
  return result.conflicts;
}

test("SM-17 · seleção independente de vozes 2 e 8 por ataque, inclusive após a barra, sem editar a obra", () => {
  const p = createScore("Entradas", ["piano", "flute"], 2);
  const upper = p.score.parts[0]!;
  ensureVoice(p, upper.id, 8);
  const a = upper.measures[0]!, b = upper.measures[1]!;
  put(a, 1, [0, 1], 60);
  const head = put(a, 7, [1, 4], 64);
  put(a, 3, [1, 4], 66);
  const middle = put(a, 1, [1, 2], 62);
  const same = put(a, 7, [1, 2], 67);
  const tail = put(b, 7, [0, 1], 72);
  put(b, 1, [1, 4], 69);
  put(upper.staves![0]!.measures[0]!, 1, [1, 4], 48);
  const before = structuredClone(p);
  const range = { ...selected(p, [7, 1]), from: at(0, 1, 4), to: at(1, 1, 4) };
  const result = preview(p, range, notes);
  expect(result).toMatchObject({ kind: "filter", voiceId: a.voices[7]!.id, start: [1, 4],
    ids: [head.id, middle.id, same.id, tail.id], notes: 4, rests: 0, hidden: 0 });
  expect(result).not.toHaveProperty("project");
  expect(p).toEqual(before);
});

test("SM-17 · pausas visíveis e ocultas têm filtros distintos e o fim é exclusivo", () => {
  const p = createScore("Respiração", "flute", 1);
  const m = p.score.parts[0]!.measures[0]!;
  const note = put(m, 1, [1, 4], 60);
  const [rest, , hidden] = m.voices[1]!.events;
  Object.assign(hidden!, { hidden: true });
  const range = selected(p);
  expect(preview(p, range, { kind: "filter", events: "rests" })).toMatchObject({ ids: [rest!.id], rests: 1, hidden: 0 });
  expect(preview(p, range, { kind: "filter", events: "hidden" })).toMatchObject({ ids: [hidden!.id], rests: 0, hidden: 1 });
  expect(preview(p, range, { kind: "filter", events: "all" })).toMatchObject({
    ids: [rest!.id, note.id, hidden!.id], notes: 1, rests: 1, hidden: 1 });
  expect(() => preview(p, { ...range, to: at(0, 1, 4) }, notes)).toThrow(/nenhum|sem nota/i);
  for (const voices of [[], [1, 1], [-1], [0.5], [8], [7]]) {
    expect(() => preview(p, { ...range, voices }, notes)).toThrow(/voz|vozes/i);
  }
  expect(() => preview(p, { ...range, from: at(0, 1) }, notes)).toThrow(/região|fim/i);
  expect(() => preview(p, { ...range, staffId: "ausente" }, notes)).toThrow(/pauta/i);
  expect(() => preview(p, range, { kind: "merge", target: 1 })).toThrow(/destino/i);
  expect(() => preview(p, range, { kind: "merge", target: 8 })).toThrow(/voz|destino/i);
});

test("SM-17 · fusão parcial move notas, preserva as duas mãos e forma um acorde no ataque de mesma duração", async () => {
  const p = createScore("Canto e resposta", ["piano", "flute"], 2);
  const upper = p.score.parts[0]!;
  const m = upper.measures[0]!;
  const [dest, source] = m.voices;
  dest!.name = "Voz principal";
  source!.name = "Resposta";
  source!.lyricLanguages = ["pt-BR", null, "es"];
  const first = put(m, 1, [0, 1], 55);
  const moved = put(m, 1, [1, 4], 60);
  Object.assign(moved, { text: "dolce", chord: "C", lyrics: ["Lu-", "", "Sol"], stem: "down", crossStaff: true });
  const base = put(m, 0, [1, 2], 62);
  const extra = put(m, 1, [1, 2], 66);
  extra.extra = [69];
  put(m, 3, [1, 2], 74);
  const end = put(m, 1, [3, 4], 57);
  const before = structuredClone(p);
  const range = { ...selected(p, [3, 1], 0), from: at(0, 1, 4), to: at(0, 3, 4) };
  const result = preview(p, range, merge);
  expect(p).toEqual(before);
  if (result.kind !== "merge") throw new Error("A prévia deve aceitar os dois acordes simultâneos.");
  expect(result).toMatchObject({ voiceId: dest!.id, start: [1, 4], ids: [moved.id, base.id], moved: 1, joined: 2 });
  const out = result.project;
  const part = out.score.parts[0]!;
  const v = part.measures[0]!.voices;
  expect(out.score.revision).toBe(p.score.revision + 1);
  expect(out.instruments).toEqual(p.instruments);
  expect(out.layouts).toEqual(p.layouts);
  expect(out.score.parts[1]).toEqual(p.score.parts[1]);
  expect(part.staves).toEqual(upper.staves);
  expect(part.measures[1]).toEqual(upper.measures[1]);
  expect(v[2]).toEqual(m.voices[2]);
  expect(v[0]).toMatchObject({ id: dest!.id, name: dest!.name, lyricLanguages: source!.lyricLanguages });
  expect(v[1]).toMatchObject({ id: source!.id, name: source!.name, lyricLanguages: source!.lyricLanguages });
  expect(v[1]!.events.filter(e => e.kind === "note")).toEqual([first, end]);
  expect(v[3]!.events.every(e => e.kind === "rest")).toBe(true);
  expect(v[0]!.events.filter(e => e.kind === "note")).toEqual([moved, { ...base, extra: [66, 69, 74] }]);
  expect(attacks(v)).toEqual(attacks(m.voices));
  for (const line of v) expect(sum(line.events.map(e => e.duration))).toEqual([1, 1]);
  expect(await readProject(await writeProject(out))).toEqual({ status: "ok", project: out });
  expect(p).toEqual(before);
});

test("SM-17 · ritmos sobrepostos em dois compassos indicam voz e ataque sem aceitar a parte válida", () => {
  const p = createScore("Conflitos", "flute", 2);
  const [a,b] = p.score.parts[0]!.measures;
  put(a!, 1, [0, 1], 64);
  put(a!, 0, [1, 4], 62, [1, 2]);
  put(a!, 1, [1, 4], 67);
  put(b!, 0, [0, 1], 60, [1, 2]);
  put(b!, 1, [1, 4], 69);
  const issues = blocked(p);
  for (const index of [0,1]) expect(issues).toContainEqual(expect.objectContaining({
    voice: 1, index, at: [1, 4], reason: expect.stringMatching(/sobrepos|duraç|ritmo/i) }));
  expect(blocked(p, { ...selected(p), from: at(0, 1, 8) })[0]!.reason).toMatch(/limite|cort|atravess/i);
});

test("SM-17 · metadados que o acorde não comporta, pausas protegidas e uníssonos impedem a fusão", () => {
  for (const changes of [
    { midi: 60 }, { accidental: "#" }, { lyrics: ["lá"] }, { chord: "Em" }, { text: "solista" },
    { marks: ["staccato"] }, { stem: "down" }, { grace: [61] }, { gate: 75 }, { head: "X" },
    { beam: "break" }, { extra: Array.from({ length: 15 }, (_, i) => 70 + i) },
  ]) {
    const p = createScore("Campos", "flute", 1);
    const bar = p.score.parts[0]!.measures[0]!;
    put(bar, 0, [0, 1], 60);
    Object.assign(put(bar, 1, [0, 1], 63), changes);
    blocked(parseProject(p));
  }
  for (const decoration of [{ text: "a tempo" }, { hidden: true }, { marks: ["p"] }, { beam: "break" }]) {
    const p = createScore("Pausa", "flute", 1);
    const bar = p.score.parts[0]!.measures[0]!;
    put(bar, 1, [1, 4], 62);
    Object.assign(bar.voices[0]!.events[0]!, decoration);
    expect(blocked(p)[0]!.reason).toMatch(/pausa/i);
  }
  const kit = createScore("Golpes", "kit", 1);
  const bar = kit.score.parts[0]!.measures[0]!;
  put(bar, 0, [0, 1], 42);
  put(bar, 1, [0, 1], 46);
  expect(blocked(kit)[0]!.reason).toMatch(/percussão|golpe/i);
});

test("SM-17 · digitações de TAB ficam alinhadas às alturas e uma mesma corda não comporta duas casas", () => {
  const p = createScore("Cordas", "guitar", 1);
  const bar = p.score.parts[0]!.measures[0]!;
  const first = put(bar, 0, [0, 1], 64);
  Object.assign(first, { tab: { string: 1, fret: 0 }, extra: [55], extraTabs: [{ string: 3, fret: 0 }] });
  const other = put(bar, 1, [0, 1], 59);
  Object.assign(other, { tab: { string: 2, fret: 0 }, extra: [50], extraTabs: [{ string: 4, fret: 0 }] });
  const result = preview(parseProject(p), selected(p), merge);
  if (result.kind !== "merge") throw new Error("As quatro cordas são distintas.");
  expect(result.project.score.parts[0]!.measures[0]!.voices[0]!.events[0]).toEqual({
    ...first, extra: [55, 59, 50], extraTabs: [first.extraTabs![0], other.tab, other.extraTabs![0]],
  });
  other.midi = 65;
  other.tab = { string: 1, fret: 1 };
  expect(blocked(parseProject(p))[0]!.reason).toMatch(/corda/i);
});

test("SM-17 · uma ligadura inteira muda de voz com um ataque, uma ponta solta e um acorde sobre a ligadura são bloqueados", () => {
  const p = createScore("Sustentação", "flute", 2);
  const [a,b] = p.score.parts[0]!.measures;
  const from = put(a!, 1, [3, 4], 62);
  const to = put(b!, 1, [0, 1], 62);
  Object.assign(from, connect(from, to, "tie"));
  const selectedRange = selected(p);
  expect(blocked(p, { ...selectedRange, to: at(0, 1) })[0]!.reason).toMatch(/ligadura/i);
  expect(blocked(p, { ...selectedRange, from: at(1) })[0]!.reason).toMatch(/ligadura/i);
  const result = preview(p, selectedRange, merge);
  if (result.kind !== "merge") throw new Error("A fusão deve manter as duas pontas.");
  const events = result.project.score.parts[0]!.measures.flatMap(m => m.voices[0]!.events);
  expect(collectAttacks(events)).toEqual([{ id: from.id, midi: 62, start: [3, 4], duration: [1, 2] }]);
  put(b!, 0, [0, 1], 70);
  expect(blocked(p).some(c => /ligadura/i.test(c.reason))).toBe(true);
});

test("SM-17 · a fusão protege o grupo de quiáltera e o idioma de uma estrofe já ocupada", () => {
  const p = createScore("Grupos", "flute", 1);
  const bar = p.score.parts[0]!.measures[0]!;
  const item = put(bar, 1, [1, 4], 62);
  const triplet = { ...p, score: makeTriplet(p.score, item.id) };
  expect(blocked(triplet)[0]!.reason).toMatch(/tercina|quiáltera/i);
  put(bar, 0, [0, 1], 64).lyrics = ["Sol"];
  item.lyrics = ["Sun"];
  bar.voices[0]!.lyricLanguages = ["pt-BR"];
  bar.voices[1]!.lyricLanguages = ["en"];
  expect(blocked(p)[0]!.reason).toMatch(/idioma/i);
});
