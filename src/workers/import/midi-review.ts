import type { Part } from "../../core/model";
import { collectAttacks } from "../../core/ties";
import { fraction, type Fraction } from "../../core/time";
import { countPart } from "./diff";
import { partReview, remember } from "./review";

export type MidiOrigin = { start: number; end: number; midi: number };
export type MidiOrigins = Map<string, MidiOrigin[]>;

/** No arquivo, cada note-on pertence à barra que contém seu pulso original.
 * Na cópia, reconstruir os ataques pelas vozes prontas, unindo as ligaduras.
 * Manter a origem de cada altura, inclusive em acordes criados pela grade. */
export function reviewMidiPart(part: Part, name: string, percussion: boolean, ppq: number,
    notes: MidiOrigin[], origins: MidiOrigins, barAt: (n: number, d: number) => number) {
  const review = partReview(name, part.measures.length);
  const attacks = { source: notes.length, result: 0 };
  review.attacks = attacks;
  for (const item of review.measures) item.attacks = { source: 0, result: 0 };
  review.result = countPart(part, percussion, review.measures);
  const whole = 4 * ppq;
  for (const note of notes) {
    const bar = review.measures[barAt(note.start, whole) - 1]!;
    bar.source.notes++;
    bar.attacks!.source++;
    if (percussion) bar.source.percussion++;
  }
  const ticks = ([n, d]: Fraction) => {
    const [a, b] = fraction(n * whole, d);
    return b === 1 ? String(a) : a + "/" + b;
  };

  // Os marcadores só existem durante a conversão. Uma relação incompleta
  // torna a contagem incerta e impede abrir uma cópia como se fosse íntegra.
  function invalid(): never {
    throw Object.assign(new Error("MIDI — a conferência dos ataques falhou em " + name + "."), { status: 422 });
  }
  for (const [s, line] of [part, ...(part.staves ?? [])].entries()) {
    for (const v of line.measures[0]!.voices.keys()) {
      const events = line.measures.flatMap(m => m.voices[v]!.events);
      for (const attack of collectAttacks(events)) {
        const references = origins.get(attack.id);
        if (!references?.length) invalid();
        const source = references.shift()!;
        if (!references.length) origins.delete(attack.id);
        const sourceMeasure = barAt(source.start, whole);
        const measure = barAt(...attack.start);
        review.measures[measure - 1]!.attacks!.result++;
        attacks.result++;

        function check(kind: "anchors" | "durations" | "pitches", origin: number, result: string) {
          const counter = review.checks[kind];
          counter.checked++;
          if (String(origin) === result) return;
          counter.changed++;
          remember(review, { kind, measure, sourceMeasure, staff: s + 1, voice: v + 1, source: String(origin), result });
        }
        check("anchors", source.start, ticks(attack.start));
        check("durations", source.end - source.start, ticks(attack.duration));
        check("pitches", source.midi, String(attack.midi));
      }
    }
  }
  if (origins.size || attacks.source !== attacks.result) invalid();
  review.source.notes = attacks.source;
  if (percussion) review.source.percussion = attacks.source;
  return { ...review, attacks };
}
