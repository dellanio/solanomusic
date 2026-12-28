import type { Project } from "../../core/archive";
import type { MusicEvent } from "../../core/model";
import { dynamics } from "./xml-values";

export type Counts = {
  parts: number; measures: number; voices: number; notes: number; rests: number; chords: number;
  lyrics: number; dynamics: number; ties: number; tabs: number; percussion: number; grace: number;
};
export type XmlReport = { source: Counts; result: Counts; losses: string[]; warnings: string[] };

export function emptyCounts(): Counts {
  return { parts: 0, measures: 0, voices: 0, notes: 0, rests: 0, chords: 0,
    lyrics: 0, dynamics: 0, ties: 0, tabs: 0, percussion: 0, grace: 0 };
}

/** Mesmo critério para a grade completa e para cada pauta de um compasso. */
export function countSigns(e: MusicEvent, result: Counts) {
  result.dynamics += e.marks?.filter(mark => dynamics.has(mark)).length ?? 0;
  if (e.kind !== "note") return;
  if (e.chord) result.chords++;
  if (e.tab) result.tabs++;
  result.tabs += e.extraTabs?.filter(Boolean).length ?? 0;
  result.lyrics += e.lyrics?.filter(Boolean).length ?? (e.lyric ? 1 : 0);
}

export function countProject(project: Project): Counts {
  const result = emptyCounts();
  const { parts } = project.score;
  result.parts = parts.length;
  result.measures = parts[0]!.measures.length;
  const instruments = new Map(project.instruments.map(i => [i.id, i]));
  for (const part of parts) {
    const profile = instruments.get(part.instrumentId)!;
    for (const staff of [part, ...(part.staves ?? [])]) {
      let voices = 0;
      for (const [index, bar] of staff.measures.entries()) {
        voices = Math.max(voices, bar.voices.length);
        for (const [v, voice] of bar.voices.entries()) {
          for (const [j, e] of voice.events.entries()) {
            countSigns(e, result);
            if (e.kind === "rest") {
              if (!e.hidden) result.rests++;
              continue;
            }
            const count = 1 + (e.extra?.length ?? 0);
            result.notes += count;
            if (profile.percussion) result.percussion += count;
            result.grace += e.grace?.length ?? 0;
            if (e.marks?.includes("tie")) {
              const next = voice.events[j + 1] ?? staff.measures[index + 1]?.voices[v]?.events[0];
              if (next?.kind === "note") {
                const target = [next.midi, ...(next.extra ?? [])];
                result.ties += [e.midi, ...(e.extra ?? [])].filter(midi => target.includes(midi)).length;
              }
            }
          }
        }
      }
      result.voices += voices;
    }
  }
  return result;
}

const labels: Record<keyof Counts, string> = {
  parts: "Partes", measures: "Compassos", voices: "Vozes", notes: "Notas", rests: "Pausas visíveis",
  chords: "Cifras", lyrics: "Sílabas de letra", dynamics: "Dinâmicas", ties: "Ligaduras",
  tabs: "Posições de TAB", percussion: "Golpes de percussão", grace: "Notas de ornamento",
};

/** Nunca inferir a perda de um símbolo só porque a contagem dele é zero. */
export function diff(source: Counts, result: Counts, reference: Partial<Counts> = {}): XmlReport {
  const losses: string[] = [];
  const warnings: string[] = [];
  for (const key of Object.keys(labels) as (keyof Counts)[]) {
    const expected = reference[key];
    const before = source[key];
    const after = result[key];
    if (expected !== undefined && Number.isSafeInteger(expected) && expected >= 0 && expected !== before) {
      (expected > before ? losses : warnings).push(
        labels[key] + " — referência " + expected + ", arquivo de origem " + before + ".");
    }
    if (before !== after) {
      (before > after ? losses : warnings).push(
        labels[key] + " — arquivo de origem " + before + ", cópia convertida " + after + ".");
    }
  }
  return { source: { ...source }, result: { ...result }, losses, warnings };
}
