import type { Project } from "../archive";
import type { Measure, MusicEvent } from "../model";
import { collectAttacks } from "../ties";
import { fraction, sum, type Fraction } from "../time";
import { resolveMix, soundProfile, type MixPart } from "./mix";
import { playbackRoute, staffMeasures } from "./route";
import { appendTempo } from "./tempo";

export const ppq = 960;
const levels = new Map(
  Object.entries({
    pppp: 16,
    ppp: 25,
    pp: 36,
    p: 47,
    mp: 59,
    mf: 77,
    f: 91,
    ff: 105,
    fff: 116,
    ffff: 126,
  }),
);

type Expression = { velocity: number; gate: number; program: number };
type Tone = { ornament?: true; id: string; midi: number; start: number; end: number; velocity: number; program: number };
type Run = {
  first: number; last: number; offset: Fraction; blockStart: number;
  contextBars: number[] | undefined;
};

export function tick(value: Fraction) {
  return Math.round((value[0] * 4 * ppq) / value[1]);
}

type State = { velocity: number; program: number };

function express(event: MusicEvent & { gate?: number | undefined }, state: State): Expression {
  const marks = event.marks ?? [];
  for (const mark of marks) {
    state.velocity = levels.get(mark) ?? state.velocity;
    if (mark.startsWith("program:")) {
      const value = mark.slice(8);
      if (!/^\d{1,3}$/.test(value) || Number(value) > 127) {
        throw new Error("Programa MIDI inválido no evento " + event.id + ".");
      }
      state.program = Number(value);
    }
  }
  const accent = marks.includes("marcato") ? 25 : marks.includes("accent") ? 17 : 0;
  const level = marks.includes("sfz")
    ? 121
    : marks.includes("fp")
      ? 100
      : Math.min(127, state.velocity + accent);
  if (marks.includes("fp")) state.velocity = levels.get("p")!;
  const percent = event.kind === "note" ? event.gate : undefined;
  if (percent !== undefined) {
    if (!Number.isInteger(percent) || percent < 1 || percent > 100)
      throw new Error("Duração de execução inválida na nota " + event.id + ". Use de 1% a 100%.");
    return { velocity: level, gate: percent / 100, program: state.program };
  }
  const gate = marks.includes("staccatissimo")
    ? 0.25
    : marks.includes("staccato")
      ? 0.5
      : marks.includes("portato")
        ? 0.8
        : 1;
  return { velocity: level, gate, program: state.program };
}

// A apojatura tem altura explícita, mas não tem duração escrita. Reserva
// espaço no primeiro evento, sem consumir tempo da continuação de uma ligadura.
function graceWindow(event: MusicEvent, span: number) {
  if (event.kind !== "note" || !event.grace?.length) return 0;
  const count = event.grace.length;
  if (span <= count) throw new Error("O ornamento da nota " + event.id + " não cabe na duração de execução.");
  const fraction = event.marks?.includes("acciaccatura") ? 0.125 : 0.25;
  return Math.max(count, Math.min(Math.round(span * fraction), count * ppq / 8));
}

function voiceLine(staff: Measure[], ordinal: number, program: number, runs: Run[]): Tone[] {
  const entrances = new Map<number, State>();
  const state = { velocity: 77, program };
  const notes: Tone[] = [];
  let blockStart = -1;
  for (const run of runs) {
    if (run.blockStart !== blockStart) {
      blockStart = run.blockStart;
      entrances.clear();
      state.velocity = 77;
      state.program = program;
      // A mesma entrada que definiu o andamento determina o timbre e a
      // dinâmica de cada voz. Uma casa omitida não muda nenhum dos três.
      for (const i of run.contextBars ?? []) {
        entrances.set(i, { ...state });
        for (const event of staff[i]!.voices[ordinal]?.events ?? []) express(event, state);
      }
    }
    // O retorno restaura o estado da visita. Um salto para a frente não
    // deve aplicar alterações que estavam no trecho omitido.
    const saved = entrances.get(run.first);
    if (saved) Object.assign(state, saved);
    const expression = new Map<string, Expression>();
    const ornaments = new Map<string, MusicEvent>();
    const events: MusicEvent[] = [];
    for (let i = run.first; i <= run.last; i++) {
      entrances.set(i, { ...state });
      const m = staff[i]!;
      const voice = m.voices[ordinal];
      if (voice) {
        for (const event of voice.events) {
          events.push(event);
          expression.set(event.id, express(event, state));
          if (event.kind === "note" && event.grace?.length) ornaments.set(event.id, event);
        }
      } else {
        events.push({
          id: m.id, kind: "rest", hidden: true, start: [0, 1], duration: m.pickup ?? m.meter,
        });
      }
    }
    const delays = new Map<string, number>();
    // Somente compassos contíguos podem compartilhar uma ligadura.
    for (const attack of collectAttacks(events)) {
      const { velocity, gate, program } = expression.get(attack.id)!;
      const absolute = sum([run.offset, attack.start]);
      const start = tick(absolute);
      const stop = tick(sum([absolute, attack.duration]));
      const end = start + Math.max(1, Math.round((stop - start) * gate));
      const event = ornaments.get(attack.id);
      if (event?.kind === "note" && event.grace?.length) {
        const firstEnd = tick(sum([absolute, event.duration]));
        const span = Math.max(1, Math.round((firstEnd - start) * gate));
        const delay = graceWindow(event, span);
        const count = event.grace.length;
        for (const [i, midi] of event.grace.entries()) {
          notes.push({
            id: attack.id, midi, velocity, program, ornament: true,
            start: start + Math.round(i * delay / count),
            end: start + Math.round((i + 1) * delay / count),
          });
        }
        // O acorde inteiro entra junto depois de uma única sequência de ornamentos.
        delays.set(attack.id, delay);
        ornaments.delete(attack.id);
      }
      notes.push({ id: attack.id, midi: attack.midi, start: start + (delays.get(attack.id) ?? 0),
        end, velocity, program });
    }
    for (const id of ornaments.keys()) {
      throw new Error("O ornamento da nota " + id + " exige um novo ataque. Revise a ligadura.");
    }
  }
  return notes;
}

export function regularPulse([n,d]: Fraction) {
  return d === 8 && n > 3 && n % 3 === 0 ? 3 : 1;
}

// O evento de fórmula do SMF só admite um intervalo fixo entre cliques.
// Para grupos irregulares, usa-se a unidade comum (colcheia em 7/8).
function metronomeClocks(meter: Fraction, groups: number[] | undefined) {
  const size = !groups ? regularPulse(meter) : groups.every(g => g === groups[0]) ? groups[0]! : 1;
  const clocks = 96 * size / meter[1];
  return Number.isInteger(clocks) && clocks > 0 && clocks <= 255 ? clocks : 24;
}

/** Relógio único de MIDI, ensaio e áudio final. Só arredonda os limites absolutos. */
export function timing(
  p: Project,
  start = 0,
  linear = false,
  endMeasure?: number,
) {
  const route = playbackRoute(p, start, linear, endMeasure);
  const ramps = route.filter(bar => bar.tempoTo !== undefined).length;
  const budget = Math.floor(65536 / Math.max(1, ramps));
  const meters: { at: number; meter: Fraction; clocks: number }[] = [];
  const tempos: { at: number; bpm: number }[] = [];
  const runs: Run[] = [];
  const gaps: { at: number; end: number }[] = [];
  let offset: Fraction = [0, 1];
  let origin = 0;
  const bars = route.map(({ index, meter, duration, bpm, groups, tempoTo, block, first, contextBars }) => {
    const run = runs.at(-1);
    if (run && run.blockStart !== first) {
      // Duas semínimas a 120 por minuto dão um segundo no relógio e
      // também no MIDI. A pausa não cria um compasso nem dispara cliques.
      const at = tick(offset);
      origin = at + 2 * ppq;
      gaps.push({ at, end: origin });
      appendTempo(tempos, at, origin, 120, undefined, budget);
      offset = fraction(origin, 4 * ppq);
    }
    const at = tick(offset);
    const prev = meters.at(-1);
    const clocks = metronomeClocks(meter, groups);
    if (!prev || prev.meter[0] !== meter[0] || prev.meter[1] !== meter[1] || prev.clocks !== clocks)
      meters.push({ at, meter, clocks });
    if (run && run.blockStart === first && index === run.last + 1) run.last = index;
    else runs.push({ first: index, last: index, offset, blockStart: first, contextBars });
    const position = offset;
    offset = sum([offset, duration]);
    const end = tick(offset);
    appendTempo(tempos, at, end, bpm, tempoTo, budget);
    return { index, meter, duration, bpm, groups, position, at, end, block, localTick: at - origin };
  });
  return { meters, tempos, ticks: tick(offset), runs, bars, gaps };
}

export function timeline(
  p: Project,
  start = 0,
  linear = false,
  mix: MixPart[] = resolveMix(p),
  endMeasure?: number,
) {
  const { runs, ...time } = timing(p, start, linear, endMeasure);
  const tracks = mix.map(strip => {
    const part = p.score.parts.find(item => item.id === strip.partId)!;
    const profile = soundProfile(p, strip.instrument);
    const voices = staffMeasures(part).flatMap(staff => {
      const count = staff.reduce((n, m) => Math.max(n, m.voices.length), 0);
      return Array.from({ length: count }, (_, ordinal) =>
        voiceLine(staff, ordinal, profile.program, runs),
      ).filter(notes => notes.length);
    });
    return { ...strip, ...profile, voices };
  });
  return { tracks, ...time };
}
