import type { Project } from "../archive";
import { clock, performancePlan, type AudioNote, type PlaybackOptions } from "./plan";
import { staffMeasures } from "./route";
import { regularPulse, tick, timing } from "./timeline";
import { compare, subtract, sum, type Fraction } from "../time";

// Preferências exclusivas da prévia. Os renderizadores finais recebem PlaybackOptions.
export type StudyOptions = PlaybackOptions & {
  speed?: number;
  metronome?: boolean;
  countIn?: boolean;
  loop?: boolean;
  guide?: boolean;
};

function studyFactor(options: StudyOptions) {
  const speed = options.speed ?? 100;
  if (!Number.isFinite(speed) || speed < 25 || speed > 200)
    throw new Error("Escolha uma velocidade de estudo entre 25% e 200%.");
  return 100 / speed;
}

// A velocidade de estudo altera a música e preserva cada pausa de um
// segundo. Ataques, solturas e pulsos só aparecem fora dessas pausas.
function studyClock(factor: number, secondsAt: (tick: number) => number, gaps: { end: number }[]) {
  const ends = gaps.map(gap => secondsAt(gap.end));
  return (seconds: number) => {
    if (factor === 1) return seconds;
    let lo = 0;
    let hi = ends.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (ends[mid]! <= seconds) lo = mid + 1;
      else hi = mid;
    }
    return (seconds - lo) * factor + lo;
  };
}

// Cursor, ataque e metrônomo usam a mesma posição absoluta. Somar durações
// em segundos podia deslocar a busca para depois do ataque da primeira nota.
function beatMap(
  bars: ReturnType<typeof timing>["bars"],
  secondsAt: (tick: number) => number,
  factor: number,
  scale: (seconds: number) => number,
) {
  return bars.map(({ index, meter, duration, bpm, groups, position, at, end, block, localTick }) => {
    const [n, d] = meter;
    const unit = 60 / bpm * 4 / d * factor;
    const regular = regularPulse(meter);
    let previous = 0;
    const starts = groups?.map(size => {
      const offset = previous;
      previous += size;
      return offset;
    });
    const count = starts?.length ?? n / regular;
    const offset = (i: number) => starts?.[i] ?? i * regular;
    const skip = subtract(meter, duration);
    function pulse(i: number) {
      const beat: Fraction = [offset(i), d];
      if (compare(beat, skip) < 0) return;
      return scale(secondsAt(tick(sum([position, subtract(beat, skip)]))));
    }
    return {
      index, block, localTick, start: scale(secondsAt(at)), end: scale(secondsAt(end)),
      count, pickup: skip[0] !== 0, full: unit * n, before: (i: number) => unit * offset(i), pulse,
    };
  });
}

export function studyBars(p: Project, options: StudyOptions) {
  const factor = studyFactor(options);
  const { bars, tempos, gaps } = timing(p, options.startMeasure, options.linear, options.endMeasure);
  const secondsAt = clock(tempos);
  return beatMap(bars, secondsAt, factor, studyClock(factor, secondsAt, gaps));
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
    if (note.ornament) continue;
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
  const factor = studyFactor(options);
  const plan = performancePlan(p, { scope: "current", ...options }, options.metronome === true);
  const normal = plan.audio;
  const scale = studyClock(factor, plan.secondsAt, plan.gaps);
  const bars = beatMap(plan.bars, plan.secondsAt, factor, scale);
  if (!(normal.seconds > 0)) throw new Error("O trecho é curto demais para a pulsação escolhida.");
  const notes = factor === 1 ? normal.notes : normal.notes.map(note => ({
    ...note, start: scale(note.start), end: scale(note.end),
  }));
  if (options.guide) harmony(p, notes);
  const first = bars[0]!;
  return {
    notes, bars, seconds: scale(normal.seconds),
    countIn: options.countIn ? first.full : 0,
  };
}

type StudyPlan = ReturnType<typeof prepareStudy>;

/** A contagem precede apenas a primeira visita. Gera pulsos por demanda. */
export function* pulses(plan: StudyPlan, options: StudyOptions, from: number) {
  const first = plan.bars[0]!;
  if (from < 0) {
    for (let i = 0; i < first.count; i++) {
      const at = first.before(i) - plan.countIn;
      if (at >= from) yield { at, strong: !i };
    }
  }
  if (!options.metronome) return;
  let base = 0;
  do {
    let heard = false;
    for (const bar of plan.bars) {
      if (base + bar.end <= from) continue;
      for (let i = 0; i < bar.count; i++) {
        const offset = bar.pulse(i);
        if (offset === undefined || offset + base < from) continue;
        if (offset >= bar.end) break;
        heard = true;
        yield { at: base + offset, strong: !bar.pickup && !i };
      }
    }
    // Uma anacruse isolada pode terminar antes de qualquer pulso. Sem
    // essa saída, um laço sem cliques bloquearia o agendamento do áudio.
    if (!heard && base >= from) return;
    base += plan.seconds;
  } while (options.loop);
}
