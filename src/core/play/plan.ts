import type { Project } from "../archive";
import { resolveMix, type PlaybackOptions } from "./mix";
import { ppq, timeline } from "./timeline";
import { playbackWarnings } from "./indications";

export { resolveMix, type Mix, type PlaybackOptions } from "./mix";
export const tailSeconds = 0.25;

export type AudioNote = {
  id: string;
  ornament?: true;
  partId: string;
  instrument: string;
  midi: number;
  velocity: number;
  program: number;
  percussion: boolean;
  start: number;
  end: number;
  gain: number;
  pan: number;
};

// Integra cada trecho de andamento uma vez. As extremidades de uma mesma
// nota podem cair em trechos diferentes, como em uma ligadura entre compassos.
export function clock(tempos: { at: number; bpm: number }[]) {
  const changes: { at: number; time: number; rate: number }[] = [];
  for (const { at, bpm } of tempos) {
    const prev = changes.at(-1);
    const time = prev ? prev.time + (at - prev.at) * prev.rate : 0;
    changes.push({ at, time, rate: 60 / (bpm * ppq) });
  }
  return (tick: number) => {
    let lo = 0;
    let hi = changes.length;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (changes[mid]!.at <= tick) lo = mid;
      else hi = mid;
    }
    const change = changes[lo]!;
    return change.time + (tick - change.at) * change.rate;
  };
}

/** Plano puro em segundos. A amplitude de pico é gain × velocity / 127. */
export function performancePlan(p: Project, options: PlaybackOptions, pulseOnly = false) {
  const mix = resolveMix(p, options.mix, options.scope, options.parts);
  if (!mix.length) throw new Error("A mixagem está em silêncio. Revise os solos, os mudos e os volumes.");
  const { tracks, tempos, ticks, bars, gaps } = timeline(p, options.startMeasure, options.linear, mix, options.endMeasure);
  const missing = tracks.filter(t => t.sound === "none" && t.voices.length).map(t => t.name);
  if (missing.length && !options.light) {
    throw new Error("Sem timbre para " + missing.join(", ") + ". Escolha um substituto ou exclua a parte da mistura atual.");
  }

  const secondsAt = clock(tempos);
  const notes: AudioNote[] = [];
  for (const { partId, instrument, percussion, pan, volume, voices } of tracks) {
    for (const voice of voices) {
      for (const note of voice) {
        notes.push({
          ...note, partId, instrument, percussion, pan, gain: volume,
          start: secondsAt(note.start), end: secondsAt(note.end),
        });
      }
    }
  }
  if (!notes.length && !pulseOnly) throw new Error("Insira uma nota para ouvir o trecho.");
  notes.sort((a, b) => a.start - b.start);
  const ends = notes.map(note => note.end).sort((a, b) => a - b);
  let finished = 0;
  let peak = 0;
  for (const [i, note] of notes.entries()) {
    while (finished < ends.length && ends[finished]! <= note.start) finished++;
    peak = Math.max(peak, i + 1 - finished);
  }
  const normal = Math.min(0.3, 0.9 / Math.max(1, peak));
  for (const note of notes) note.gain *= normal;
  const warnings = playbackWarnings(p, bars, tracks.map(t => t.partId));
  return { bars, gaps, secondsAt, audio: { notes, seconds: secondsAt(ticks), substitutions: missing, warnings } };
}

export function audioPlan(p: Project, options: PlaybackOptions = {}) {
  return performancePlan(p, options).audio;
}
