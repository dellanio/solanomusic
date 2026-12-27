import { collectIds, validateScore, type Measure, type MusicEvent, type Score } from "./model";
import { compare, fraction, subtract, sum, type Fraction } from "./time";

function capacity(value: Fraction, meter: Fraction): Fraction {
  const length = fraction(...value);
  if (!length[0] || compare(length, meter) >= 0) {
    throw new RangeError("A anacruse precisa ser positiva e menor que o compasso.");
  }
  return length;
}

function allocateId(score: Score) {
  const used = collectIds(score);
  let next = 0;
  return () => {
    let id: string;
    do {
      id = "pickup-" + next++;
    } while (used.has(id));
    return id;
  };
}

function rest(id: string, start: Fraction, duration: Fraction): MusicEvent {
  return { id, kind: "rest", start, duration, hidden: false };
}

/** Insere um compasso parcial em todas as partes, preservando a grade anterior. */
export function addPickup(score: Score, value: Fraction): Score {
  const id = allocateId(score);
  const parts = score.parts.map((part) => {
    const first = part.measures[0]!;
    if (first.pickup) throw new Error("A obra já tem anacruse. Ajuste a duração da anacruse existente.");
    const pickup = capacity(value, first.meter);
    const measure: Measure = {
      id: id(),
      meter: first.meter,
      pickup,
      clef: first.clef,
      key: first.key,
      voices: first.voices.map(() => ({ id: id(), events: [rest(id(), [0, 1], pickup)] })),
    };
    return { ...part, measures: [measure, ...part.measures] };
  });
  return validateScore({ ...score, parts });
}

function empty(event: MusicEvent) {
  return event.kind === "rest" && !event.text && !event.marks?.length && !event.tuplet;
}

/** Altera a capacidade sem mover notas. Apenas pausas simples podem ser encurtadas. */
export function setPickup(score: Score, value: Fraction | null): Score {
  const id = allocateId(score);
  const parts = score.parts.map((part) => {
    const [first, ...remaining] = part.measures;
    if (!first) throw new Error("Falta o primeiro compasso.");
    const original = first.pickup ?? first.meter;
    const next = value ? capacity(value, first.meter) : fraction(...first.meter);
    const voices = first.voices.map((voice) => {
      const events: MusicEvent[] = [];
      for (const event of voice.events) {
        if (compare(sum([event.start, event.duration]), next) <= 0) {
          events.push(event);
          continue;
        }
        if (!empty(event))
          throw new Error("O conteúdo da voz excede a anacruse. Insira um compasso antes da obra.");
        if (compare(event.start, next) < 0)
          events.push({ ...event, duration: subtract(next, event.start) });
      }
      if (compare(next, original) > 0) {
        const last = events.at(-1)!;
        if (last.kind === "rest" && !last.hidden && empty(last)) {
          events[events.length - 1] = { ...last, duration: subtract(next, last.start) };
        } else {
          events.push(rest(id(), original, subtract(next, original)));
        }
      }
      return { ...voice, events };
    });
    const measure = { ...first, voices };
    if (value) measure.pickup = next;
    else delete measure.pickup;
    return { ...part, measures: [measure, ...remaining] };
  });
  return validateScore({ ...score, parts });
}
