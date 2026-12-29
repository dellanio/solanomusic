import { type Project, parseProject } from "./archive";
import { exercises } from "./exercises";
import { type ChordSpelling, transposeChord, transposeHarmony } from "./harmony";
import { checkRange, type Instrument } from "./instruments/profile";
import { chordTabs } from "./instruments/tab";
import { measureLabel } from "./measures";
import type { MusicEvent, Part, Staff } from "./model";
import { toWritten, unpitched } from "./pitch";

export type Direction = "up" | "down" | "nearest";
type Scope = {
  partId?: string;
  /** Índices de compasso na grade, a partir de zero, inclusive. */
  start?: number;
  end?: number;
  spelling?: ChordSpelling;
  keys?: boolean;
  chords?: boolean;
  allowUnfingered?: boolean;
};
export type Transposition = Scope & (
  | { semitones: number; target?: never; direction?: never }
  | { target: string; direction: Direction; semitones?: never }
);

type Note = Extract<MusicEvent, { kind: "note" }>;
type Track = { part: Part; instrument: Instrument };

export type TranspositionPreview = {
  start: number;
  end: number;
  sourceKey: string;
  resultKey: string;
  semitones: number;
  parts: number;
  skipped: number;
  notes: number;
  pitches: number;
  keys: number;
  chords: number;
  reviews: number;
  warning: number;
  outside: number;
  tabs: number;
  missingTabs: number;
  sample?: {
    instrument: string; before: number; after: number; writtenBefore: number; writtenAfter: number;
    keyBefore: string; keyAfter: string; signBefore?: string; signAfter?: string;
  };
  sampleChord?: { before: string; after: string };
  firstRange?: { instrument: string; measure: number; pitch: number };
  firstMissing?: { instrument: string; measure: number; pitch: number };
};

// Armaduras de sete bemóis a sete sustenidos, na ordem das quintas.
const major = ["Cb","Gb","Db","Ab","Eb","Bb","F","C","G","D","A","E","B","F#","C#"];
const minor = ["Abm","Ebm","Bbm","Fm","Cm","Gm","Dm","Am","Em","Bm","F#m","C#m","G#m","D#m","A#m"];

export function targetKeys(source: string): readonly string[] {
  return source.endsWith("m") ? minor : major;
}

function pitchClass(key: string) {
  const step = "C D EF G A B".indexOf(key[0]!);
  if (step < 0) throw new Error("Confira a tonalidade de referência.");
  return (step + (key[1] === "b" ? -1 : key[1] === "#" ? 1 : 0) + 12) % 12;
}

function interval(source: string, options: Transposition) {
  if (options.target !== undefined) {
    const { target, direction } = options;
    if (!targetKeys(source).includes(target)) {
      throw new Error("Escolha uma tonalidade do mesmo modo, maior ou menor.");
    }
    if (!["up", "down", "nearest"].includes(direction)) throw new Error("Escolha a direção do intervalo.");
    const up = (pitchClass(target) - pitchClass(source) + 12) % 12;
    if (up === 0) throw new Error("Escolha outro tom ou defina o intervalo em semitons para mudar a oitava.");
    return direction === "down" || (direction === "nearest" && up > 6) ? up - 12 : up;
  }
  const delta = options.semitones;
  if (!Number.isInteger(delta) || Math.abs(delta) > 24) throw new Error("Escolha até 24 semitons inteiros.");
  if (!delta) throw new Error("Escolha um intervalo diferente de zero.");
  return delta;
}

function shiftedKey(key: string, delta: number, spelling: ChordSpelling) {
  if (delta % 12 === 0) return key;
  const desired = transposeChord(key, delta, spelling);
  const supported = targetKeys(key);
  if (supported.includes(desired)) return desired;
  // Evitar uma armadura teórica de oito ou mais acidentes.
  const available = supported.find(value => pitchClass(value) === pitchClass(desired));
  if (!available) throw new Error("Confira a armadura do trecho.");
  return available;
}

function harmonySpelling(key: string, spelling: ChordSpelling): ChordSpelling {
  if (spelling !== "auto") return spelling;
  const index = targetKeys(key).indexOf(key);
  if (index < 0 || index === 7) return "auto";
  return index < 7 ? "flat" : "sharp";
}

function tracks(p: Project, partId?: string) {
  const parts = p.score.parts.filter(part => partId === undefined || part.id === partId);
  if (!parts.length) throw new Error("A parte selecionada já não está na grade.");
  const profiles = new Map(p.instruments.map(instrument => [instrument.id, instrument]));
  const pitched: Track[] = [];
  for (const part of parts) {
    const instrument = profiles.get(part.instrumentId);
    if (!instrument) throw new Error("Perfil da parte indisponível.");
    if (unpitched(instrument)) continue;
    pitched.push({ part, instrument });
  }
  if (!pitched.length) throw new Error("A seleção só contém percussão sem altura definida.");
  return { pitched, skipped: parts.length - pitched.length };
}

// Os IDs das divisões da folha pertencem à primeira pauta. Todas as demais
// pautas, inclusive as de uma parte isolada, usam os mesmos índices de coluna.
function keyStarts(p: Project) {
  return new Set(exercises(p).map(block => block.first));
}

function activeKey(staff: Staff, index: number, starts: Set<number>) {
  for (let i = index; i >= 0; i--) {
    const key = staff.measures[i]?.key;
    if (key) return key;
    if (starts.has(i)) break;
  }
  return "C";
}

/** Referência de concerto da primeira parte afinada no início do trecho. */
export function transposeReference(p: Project, partId?: string, start = 0) {
  const part = tracks(p, partId).pitched[0]!.part;
  if (!Number.isInteger(start) || start < 0 || start >= part.measures.length)
    throw new Error("Confira o compasso inicial.");
  return activeKey(part, start, keyStarts(p));
}

function checkBoundary(staff: Staff, index: number) {
  if (index <= 0 || index >= staff.measures.length) return;
  const linked = staff.measures[index - 1]!.voices.some(voice => voice.events.at(-1)?.marks?.includes("tie"));
  if (linked) throw new Error("Inclua os dois lados da ligadura entre os compassos " +
    measureLabel(staff.measures, index - 1) + " e " + measureLabel(staff.measures, index) + ".");
}

function moveNote(original: Note, profile: Instrument, staff: Staff, measure: number, keyBefore: string, keyAfter: string,
  options: Transposition, summary: TranspositionPreview): Note {
  const delta = summary.semitones;
  const spelling = options.spelling ?? "auto";
  function move(pitch: number) {
    const result = pitch + delta;
    if (result < 0 || result > 127)
      throw new Error(profile.name + ", compasso " + measureLabel(staff.measures, measure - 1) + ". A transposição excede a extensão MIDI.");
    summary.pitches++;
    const range = checkRange(profile, result);
    if (range !== "inside") {
      summary[range]++;
      summary.firstRange ??= { instrument: profile.name, measure, pitch: result };
    }
    return result;
  }

  const note = { ...original, midi: move(original.midi) };
  summary.notes++;
  if (note.extra) note.extra = note.extra.map(move);
  if (note.grace) note.grace = note.grace.map(move);
  if (delta % 12) {
    delete note.accidental;
    // A preferência explícita cabe na nota principal. O restante do acorde e
    // os ornamentos usam a armadura da pauta, inclusive na vista escrita.
    if (spelling !== "auto" && [1, 3, 6, 8, 10].includes(note.midi % 12)) {
      note.accidental = spelling === "flat" ? "b" : "#";
    }
  }
  summary.sample ??= {
    instrument: profile.name, before: original.midi, after: note.midi,
    writtenBefore: toWritten(original.midi, profile), writtenAfter: toWritten(note.midi, profile),
    keyBefore, keyAfter,
    ...(original.accidental ? { signBefore: original.accidental } : {}),
    ...(note.accidental ? { signAfter: note.accidental } : {}),
  };

  if (original.chord && options.chords !== false) {
    transposeHarmony(note, delta, harmonySpelling(keyAfter, spelling));
    if (note.chord !== original.chord) {
      summary.chords++;
      summary.sampleChord ??= { before: original.chord, after: note.chord! };
    }
    if (note.chordReview) summary.reviews++;
  }
  if (profile.strings) {
    const tabs = chordTabs(profile, note);
    summary.tabs += tabs.length;
    for (const [position, tab] of tabs.entries()) {
      if (tab) continue;
      summary.missingTabs++;
      summary.firstMissing ??= {
        instrument: profile.name, measure, pitch: position ? note.extra![position - 1]! : note.midi,
      };
    }
    if (tabs[0]) note.tab = tabs[0];
    else delete note.tab;
    if (tabs.length > 1) note.extraTabs = tabs.slice(1);
    else delete note.extraTabs;
  }
  return note;
}

// A prévia percorre a grade sem cloná-la nem escrever nela. Na confirmação,
// só a cópia de trabalho recebe as novas notas e indicações de tonalidade.
function processScore(p: Project, options: Transposition, apply: boolean): TranspositionPreview {
  const { pitched, skipped } = tracks(p, options.partId);
  const staff = pitched[0]!.part;
  const start = options.start ?? 0;
  const end = options.end ?? staff.measures.length - 1;
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || end >= staff.measures.length)
    throw new Error("Confira os compassos inicial e final do trecho.");
  const spelling = options.spelling ?? "auto";
  if (!["auto", "sharp", "flat"].includes(spelling)) throw new Error("Escolha a grafia das notas.");
  const starts = keyStarts(p);
  const sourceKey = activeKey(staff, start, starts);
  const semitones = interval(sourceKey, options);
  function nextKey(key: string) {
    if (options.keys === false) return key;
    if (options.target && key === sourceKey) return options.target;
    return shiftedKey(key, semitones, spelling);
  }
  const resultKey = nextKey(sourceKey);
  const summary: TranspositionPreview = {
    start, end, sourceKey, resultKey, semitones, parts: pitched.length, skipped,
    notes: 0, pitches: 0, keys: 0, chords: 0, reviews: 0, tabs: 0, missingTabs: 0, warning: 0, outside: 0,
  };
  for (const { part, instrument } of pitched) {
    for (const line of [part, ...(part.staves ?? [])]) {
      checkBoundary(line, start);
      checkBoundary(line, end + 1);
      let before = activeKey(line, start, starts);
      let after = nextKey(before);
      for (let i = start; i <= end; i++) {
        const bar = line.measures[i]!;
        const first = starts.has(i);
        if (i === start || first || bar.key) {
          before = bar.key ?? (first ? "C" : before);
          after = nextKey(before);
          if (after !== before) {
            summary.keys++;
            if (apply) bar.key = after;
          }
        }
        for (const voice of bar.voices) {
          for (const [j, event] of voice.events.entries()) {
            if (event.kind !== "note") continue;
            const note = moveNote(event, instrument, line, i + 1, before, after, options, summary);
            if (apply) voice.events[j] = note;
          }
        }
      }
      // Um trecho pode encerrar no meio da vigência de uma armadura.
      const next = line.measures[end + 1];
      if (apply && after !== before && next && !next.key && !starts.has(end + 1)) next.key = before;
    }
  }
  if (!summary.notes && !summary.keys) throw new Error("O trecho não contém notas ou armaduras a transpor.");
  return summary;
}

export function previewTransposition(p: Project, options: Transposition) {
  return processScore(p, options, false);
}

export function transposeMusic(p: Project, options: Transposition) {
  const copy = structuredClone(p);
  const summary = processScore(copy, options, true);
  if (summary.missingTabs && options.allowUnfingered !== true) {
    throw new Error("Confira a digitação e autorize as posições em branco na TAB.");
  }
  copy.score.revision++;
  return parseProject(copy);
}

export function transposeProject(p: Project, delta: number) {
  return transposeMusic(p, { semitones: delta });
}
