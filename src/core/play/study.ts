import type { Project } from "../archive";
import { chordNotation } from "../harmony";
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

export function countInSeconds({ meter: [n,d], bpm }: { meter: Fraction; bpm: number }) {
  return 60 / bpm * 4 / d * n;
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
      count, pickup: skip[0] !== 0, full: countInSeconds({ meter, bpm }) * factor, before: (i: number) => unit * offset(i), pulse,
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
  ["m7", [0,3,7,10]], ["6", [0,4,7,9]], ["m6", [0,3,7,9]],
  ["dim", [0,3,6]], ["aug", [0,4,8]],
  ["sus2", [0,2,7]], ["sus4", [0,5,7]],
]);

function accompaniment(label:string) {
  const parsed = chordNotation(label);
  const shape = parsed && voicings.get(parsed.quality);
  if (!parsed || !shape) throw new Error("Cifra sem guia: " + label + ". Revise a cifra ou desligue o guia.");
  const root = (parsed.root.pitch + 12) % 12;
  const bass = parsed.bass ? (parsed.bass.pitch + 12) % 12 : root;
  const upper = shape.map(interval=>48 + root + interval);
  // Mover o grau indicado para o grave. Um baixo alheio ao acorde se soma
  // à realização. Uma inversão conserva a quantidade de notas.
  const pitches = bass === root ? upper : [36 + bass, ...upper.filter(pitch=>pitch % 12 !== bass)];
  return { pitches, key:[root, parsed.quality, bass].join("/") };
}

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
    const { pitches, key } = accompaniment(label);
    if (at === note.start) {
      if (symbol !== key) throw new Error("Cifras simultâneas diferentes. Revise a grade ou desligue o guia.");
      continue;
    }
    for (const midi of pitches) {
      guides.push({ ...note, partId: "#guia", instrument: "piano", percussion: false, program: 0,
        velocity: 60, gain: 0.025, pan: 0, midi });
    }
    at = note.start;
    symbol = key;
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

type BeatPlan = Pick<ReturnType<typeof prepareStudy>, "bars" | "countIn" | "seconds">;

function pulse(at: number, strong: boolean, until: number) {
  return {
    at, strong, hz: strong ? 1320 : 880, gain: strong ? 0.055 : 0.035,
    duration: Math.min(0.035, until - at),
  };
}
export type Click = ReturnType<typeof pulse>;

/** A contagem precede apenas a primeira visita. Gera pulsos por demanda. */
export function* audiblePulses(plan: BeatPlan, options: StudyOptions, from: number) {
  const first = plan.bars[0]!;
  // Uma fórmula importada pode ter numerador arbitrário. Limitamos o
  // trabalho por passagem, inclusive os tempos omitidos pela anacruse.
  const budget = (from < 0 ? first.count : 0) +
    (options.metronome ? plan.bars.reduce((n, bar) => n + bar.count, 0) : 0);
  if (budget > 65536) throw new Error("Há pulsos demais. Revise a fórmula de compasso ou escolha um trecho.");
  if (from < 0) {
    for (let i = 0; i < first.count; i++) {
      const at = first.before(i) - plan.countIn;
      const end = i + 1 < first.count ? first.before(i + 1) - plan.countIn : 0;
      if (at >= from && at < end) yield pulse(at, !i, end);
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
        const next = i + 1 < bar.count ? bar.pulse(i + 1) : undefined;
        const end = Math.min(next ?? bar.end, bar.end);
        if (end <= offset) continue;
        heard = true;
        yield pulse(base + offset, !bar.pickup && !i, base + end);
      }
    }
    // Uma anacruse isolada pode terminar antes de qualquer pulso. Sem
    // essa saída, um laço sem cliques bloquearia o agendamento do áudio.
    if (!heard && base >= from) return;
    base += plan.seconds;
  } while (options.loop);
}

export function* pulses(plan: BeatPlan, options: StudyOptions, from: number) {
  for (const { at, strong } of audiblePulses(plan, options, from)) yield { at, strong };
}

/** O arquivo não herda andamento de estudo, guia, laço ou cliques da prévia. */
export function outputPlan(p: Project, options: PlaybackOptions) {
  const plan = performancePlan(p, options);
  const { notes, seconds } = plan.audio;
  const countIn = options.mp3Clicks?.countIn === true ? countInSeconds(plan.bars[0]!) : 0;
  const metronome = options.mp3Clicks?.metronome === true;
  const bars = countIn || metronome ? beatMap(plan.bars, plan.secondsAt, 1, time => time) : [];
  function* clicks() {
    if (!bars.length) return;
    for (const beat of audiblePulses({ bars, countIn, seconds }, { metronome }, -countIn))
      yield { ...beat, at: beat.at + countIn };
  }
  return {
    seconds: seconds + countIn, clicks,
    notes: countIn ? notes.map(note => ({
      ...note, start: note.start + countIn, end: note.end + countIn,
    })) : notes,
  };
}
