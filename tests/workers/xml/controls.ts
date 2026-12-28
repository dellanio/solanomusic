import { parseProject, type Project } from "../../../src/core/archive";
import { profile } from "../../../src/core/instruments/profile";
import type { Measure, MusicEvent } from "../../../src/core/model";
import type { Fraction } from "../../../src/core/time";
import { reference } from "../audio/sample";

// Pequenos controles sintéticos fixos. Os valores esperados no leitor externo
// são declarados à parte, sem consultar a leitura do próprio SolanoMusic.
type Note = Extract<MusicEvent, { kind: "note" }>;
const zero = [0, 1] as const;
const whole = [1, 1] as const;
const quarter = [1, 4] as const;
const half = [1, 2] as const;
const last = [3, 4] as const;
const third = [1, 12] as const;

function note(id: string, midi: number, start: Fraction, duration: Fraction, details: Partial<Note> = {}): Note {
  return { kind: "note", id, midi, start, duration, ...details };
}

function bar(id: string, ...voices: MusicEvent[][]): Measure {
  return { id, meter: [4, 4], voices: voices.map((events, i) => ({ id: id + "-v" + i, events })) };
}

function solo(title: string, instrumentId: string, ...measures: Measure[]): Project {
  return parseProject({
    score: { id: "controle", title, revision: 0, parts: [{ id: "parte", instrumentId, measures }] },
    layouts: { bpm: 96, view: "written", breaks: [] }, instruments: [profile(instrumentId)],
  });
}

export function ornaments() {
  return solo("I09 · Ornamentos e tercina", "flute",
    bar("a", [
      note("a1", 62, zero, third, { grace: [67], marks: ["acciaccatura"], tuplet: "tri" }),
      note("a2", 64, third, third, { tuplet: "tri" }),
      note("a3", 65, [1, 6], third, { tuplet: "tri" }),
      note("a4", 67, quarter, half, { marks: ["trill"] }),
      note("a5", 69, last, quarter, { marks: ["mordent"] }),
    ]),
    bar("b", [note("b1", 72, zero, whole, { marks: ["turn"] })]));
}

export function verses() {
  return solo("Vozes e estrofes", "vocal",
    bar("a", [
      note("a1", 60, zero, quarter, { lyrics: ["Ne-", "Sol"], marks: ["mf"] }),
      { kind: "rest", hidden: false, id: "a2", start: quarter, duration: quarter },
      note("a3", 62, half, quarter, { lyrics: ["ve"] }),
      note("a4", 64, last, quarter, { lyrics: ["", "a-"], marks: ["slur"] }),
    ], [note("a5", 48, zero, whole, { marks: ["slur"] })]),
    bar("b", [
      note("b1", 65, zero, quarter, { lyrics: ["", "zul"] }),
      note("b2", 67, quarter, quarter, { lyrics: ["Luz"], marks: ["tie"] }),
      note("b3", 67, half, quarter, { lyrics: ["_"] }),
      note("b4", 69, last, quarter, { lyrics: ["_"] }),
    ], [note("b5", 50, zero, whole)]));
}

export function guitar() {
  const project = solo("Cordas e capotraste", "guitar", bar("a", [note("a1", 62, zero, whole)]));
  project.instruments[0]!.capo = 2;
  const event = project.score.parts[0]!.measures[0]!.voices[0]!.events[0]!;
  Object.assign(event, {
    tab: { string: 4, fret: 10 }, extra: [66, 69],
    extraTabs: [{ string: 1, fret: 0 }, { string: 2, fret: 8 }],
  });
  return parseProject(project);
}

export function drums() {
  return solo("Bateria · mapa e vozes", "kit",
    bar("a", [
      note("a1", 38, zero, quarter, { hit: "snare", stem: "up", grace: [42], marks: ["acciaccatura"] }),
      note("a2", 37, quarter, quarter, { hit: "rim", stem: "up", head: "X" }),
      note("a3", 42, half, quarter, { hit: "closed", stem: "up", head: "X" }),
      note("a4", 46, last, quarter, { hit: "open", stem: "up", head: "CX" }),
    ], [note("a5", 36, zero, whole, { hit: "kick", stem: "down" })]));
}

export function ensemble() {
  const project = reference(1);
  project.instruments = project.instruments.map(instrument => profile(instrument.id));
  const piano = project.score.parts[3]!;
  piano.staves = [{ id: "esquerda", measures: [{
    ...bar("grave", [note("baixo", 36, zero, whole)]), clef: "bass",
  }] }];
  const snare = project.score.parts[5]!.measures[0]!.voices[0]!.events[0]!;
  if (snare.kind === "note") snare.hit = "snare";
  return parseProject(project);
}

export function landmarks() {
  const sounds = new Map([[200, 53], [201, 55], [203, 57]]);
  const bars = Array.from({ length: 203 }, (_, index) => {
    const n = index + 1;
    const midi = sounds.get(n);
    const event: MusicEvent = midi === undefined
      ? { kind: "rest", hidden: false, id: "r" + n, start: zero, duration: whole }
      : note("n" + n, midi, zero, whole);
    return bar("c" + n, [event]);
  });
  return solo("F04 · Marcos em 203 compassos", "vocal", ...bars);
}

export const controls = {
  ornamentos: ornaments, versos: verses, cordas: guitar, bateria: drums, conjunto: ensemble, marcos: landmarks,
};
