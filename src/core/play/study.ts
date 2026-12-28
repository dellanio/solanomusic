import type { Project } from "../archive";
import { audioPlan, type AudioNote, type PlaybackOptions } from "./plan";
import { performanceBars, staffMeasures } from "./route";

// Preferências exclusivas da prévia. Os renderizadores finais recebem PlaybackOptions.
export type StudyOptions = PlaybackOptions & {
  speed?: number;
  metronome?: boolean;
  countIn?: boolean;
  loop?: boolean;
  guide?: boolean;
};

export function studyBars(p: Project, options: StudyOptions) {
  const speed = options.speed ?? 100;
  if (!Number.isFinite(speed) || speed < 25 || speed > 200)
    throw new Error("Escolha uma velocidade de estudo entre 25% e 200%.");
  const route = performanceBars(p.score, p.layouts.bpm ?? 96, options.startMeasure ?? 0,
    options.linear ?? false, options.endMeasure);
  let time = 0;
  return route.map(({ index, meter, duration, bpm }) => {
    const quarter = 60 / bpm * (100 / speed);
    const compound = meter[1] === 8 && meter[0] > 3 && meter[0] % 3 === 0;
    const group = compound ? 3 : 1;
    const beat = quarter * 4 * group / meter[1];
    const count = meter[0] / group;
    const start = time;
    time += quarter * 4 * duration[0] / duration[1];
    return { index, start, end: time, beat, count, pickup: time - start < count * beat - 1e-8 };
  });
}

// Realização opcional em som real. Uma cifra desconhecida pede revisão em vez
// de gerar uma harmonia diferente da anotada.
const voicings = new Map<string, number[]>([
  ["", [0,4,7]], ["m", [0,3,7]], ["7", [0,4,7,10]], ["maj7", [0,4,7,11]],
  ["7M", [0,4,7,11]], ["m7", [0,3,7,10]], ["6", [0,4,7,9]], ["m6", [0,3,7,9]],
  ["dim", [0,3,6]], ["°", [0,3,6]], ["aug", [0,4,8]], ["+", [0,4,8]],
  ["sus2", [0,2,7]], ["sus4", [0,5,7]],
]);

function harmony(p: Project, notes: AudioNote[]) {
  const labels = new Map<string, string>();
  for (const staff of p.score.parts.flatMap(staffMeasures)) for (const bar of staff) {
    for (const voice of bar.voices) for (const event of voice.events) {
      if (event.kind === "note" && event.chord?.trim()) labels.set(event.id, event.chord.trim());
    }
  }
  const guides: AudioNote[] = [];
  let at = -1;
  let symbol = "";
  for (const note of notes) {
    const label = labels.get(note.id);
    if (!label) continue;
    if (at === note.start) {
      if (symbol !== label) throw new Error("Cifras simultâneas diferentes. Revise a grade ou desligue o guia.");
      continue;
    }
    const match = /^([A-G])([#b♯♭]?)(.*)$/.exec(label);
    const shape = match && voicings.get(match[3]!);
    if (!match || !shape) throw new Error("Cifra sem guia: " + label + ". Revise a cifra ou desligue o guia.");
    const pitch = [0,2,4,5,7,9,11]["CDEFGAB".indexOf(match[1]!)]!;
    const accidental = match[2] ? ("#♯".includes(match[2]) ? 1 : -1) : 0;
    for (const interval of shape) {
      guides.push({ ...note, partId: "#guia", instrument: "piano", percussion: false, program: 0,
        velocity: 60, gain: 0.025, pan: 0, midi: 48 + pitch + accidental + interval });
    }
    at = note.start;
    symbol = label;
  }
  for (const guide of guides) notes.push(guide);
  notes.sort((a, b) => a.start - b.start);
}

export function prepareStudy(p: Project, options: StudyOptions) {
  const bars = studyBars(p, options);
  const normal = audioPlan(p, { scope: "current", ...options });
  if (!(normal.seconds > 0)) throw new Error("O trecho é curto demais para a pulsação escolhida.");
  const factor = 100 / (options.speed ?? 100);
  const notes = factor === 1 ? normal.notes : normal.notes.map(note => ({
    ...note, start: note.start * factor, end: note.end * factor,
  }));
  if (options.guide) harmony(p, notes);
  const first = bars[0]!;
  return {
    notes, bars, seconds: normal.seconds * factor,
    countIn: options.countIn ? first.count * first.beat : 0,
  };
}

type StudyPlan = ReturnType<typeof prepareStudy>;

/** A contagem precede apenas a primeira visita. Gera pulsos por demanda. */
export function* pulses(plan: StudyPlan, options: StudyOptions, from: number) {
  const first = plan.bars[0]!;
  if (from < 0) {
    const beat = first.beat;
    const begin = Math.max(0, Math.ceil((from + plan.countIn) / beat - 1e-8));
    for (let i = begin; i < first.count; i++) yield { at: i * beat - plan.countIn, strong: !i };
  }
  if (!options.metronome) return;
  let base = 0;
  do {
    for (const bar of plan.bars) {
      if (base + bar.end <= from) continue;
      const begin = Math.max(0, Math.ceil((from - base - bar.start) / bar.beat - 1e-8));
      for (let i = begin; i < bar.count; i++) {
        const offset = bar.start + i * bar.beat;
        if (offset >= bar.end - 1e-8) break;
        yield { at: base + offset, strong: !bar.pickup && !i };
      }
    }
    base += plan.seconds;
  } while (options.loop);
}
