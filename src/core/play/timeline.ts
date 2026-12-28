import type { Project } from "../archive";
import type { Measure, MusicEvent } from "../model";
import { collectAttacks } from "../ties";
import { sum, type Fraction } from "../time";
import { resolveMix, soundProfile, type MixPart } from "./mix";
import { performanceBars, staffMeasures } from "./route";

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
type Tone = { id: string; midi: number; start: number; end: number; velocity: number; program: number };
type Run = { first: number; last: number; offset: Fraction };

function tick(value: Fraction) {
  return Math.round((value[0] * 4 * ppq) / value[1]);
}

type State = { velocity: number; program: number };

function express(event: MusicEvent, state: State): Expression {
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
  const accent = marks.includes("accent") || marks.includes("marcato") ? 17 : 0;
  const level = marks.includes("sfz")
    ? 121
    : marks.includes("fp")
      ? 100
      : Math.min(127, state.velocity + accent);
  const gate = marks.includes("staccatissimo")
    ? 0.25
    : marks.includes("staccato")
      ? 0.5
      : marks.includes("portato")
        ? 0.8
        : 1;
  return { velocity: level, gate, program: state.program };
}

function voiceLine(staff: Measure[], ordinal: number, program: number, runs: Run[]): Tone[] {
  const entrances = new Map<number, State>();
  const state = { velocity: 77, program };
  const notes: Tone[] = [];
  // Se o ensaio começa no meio da obra, recuperar o estado escrito até ali.
  for (let i = 0; i < runs[0]!.first; i++) {
    entrances.set(i, { ...state });
    for (const event of staff[i]!.voices[ordinal]?.events ?? []) express(event, state);
  }
  for (const run of runs) {
    // O retorno restaura o estado da visita. Um salto para a frente não
    // deve aplicar alterações que estavam no trecho omitido.
    const saved = entrances.get(run.first);
    if (saved) Object.assign(state, saved);
    const expression = new Map<string, Expression>();
    const events: MusicEvent[] = [];
    for (let i = run.first; i <= run.last; i++) {
      entrances.set(i, { ...state });
      const m = staff[i]!;
      const voice = m.voices[ordinal];
      if (voice) {
        for (const event of voice.events) {
          events.push(event);
          expression.set(event.id, express(event, state));
        }
      } else {
        events.push({
          id: m.id, kind: "rest", hidden: true, start: [0, 1], duration: m.pickup ?? m.meter,
        });
      }
    }
    // Somente compassos contíguos podem compartilhar uma ligadura.
    for (const attack of collectAttacks(events)) {
      const { velocity, gate, program } = expression.get(attack.id)!;
      const absolute = sum([run.offset, attack.start]);
      const start = tick(absolute);
      const stop = tick(sum([absolute, attack.duration]));
      const end = start + Math.max(1, Math.round((stop - start) * gate));
      notes.push({ id: attack.id, midi: attack.midi, start, end, velocity, program });
    }
  }
  return notes;
}

/** Relógio único de MIDI, ensaio e áudio final. Só arredonda os limites absolutos. */
export function timeline(
  p: Project,
  start = 0,
  linear = false,
  mix: MixPart[] = resolveMix(p),
  endMeasure?: number,
) {
  const bars = performanceBars(p.score, p.layouts.bpm ?? 96, start, linear, endMeasure);
  const meters: { at: number; meter: Fraction }[] = [];
  const tempos: { at: number; bpm: number }[] = [];
  const runs: Run[] = [];
  let offset: Fraction = [0, 1];
  for (const { index, meter, duration, bpm } of bars) {
    const at = tick(offset);
    const prev = meters.at(-1)?.meter;
    if (!prev || prev[0] !== meter[0] || prev[1] !== meter[1]) meters.push({ at, meter });
    if (tempos.at(-1)?.bpm !== bpm) tempos.push({ at, bpm });
    const run = runs.at(-1);
    if (run && index === run.last + 1) run.last = index;
    else runs.push({ first: index, last: index, offset });
    offset = sum([offset, duration]);
  }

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
  return { tracks, meters, tempos, ticks: tick(offset) };
}
