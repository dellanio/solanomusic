import { collectIds, mapStaffs, staffs, validateScore, type MusicEvent, type Score, type Voice } from "./model";
import { compare, fraction, subtract, sum, type Fraction } from "./time";

function allocator(score: Score) {
  const ids = collectIds(score);
  for (const part of staffs(score))
    for (const measure of part.measures) {
      for (const voice of measure.voices)
        for (const event of voice.events) {
          if (event.tuplet) ids.add(event.tuplet);
        }
    }
  let count = 0;
  return () => {
    let id: string;
    do {
      id = "region-" + count++;
    } while (ids.has(id));
    return id;
  };
}

function voices(score: Score) {
  return staffs(score).flatMap((p) => p.measures.flatMap((m) => m.voices));
}

function replace(score: Score, voice: Voice, events: MusicEvent[]): Score {
  const parts = mapStaffs(score, staff => staff.measures.map(measure => ({
    ...measure,
    voices: measure.voices.map(v => (v === voice ? { ...v, events } : v)),
  })));
  return validateScore({ ...score, parts });
}

/** Configuração 3:2. Cada nova duração já expressa o tempo real de execução. */
export function makeTriplet(score: Score, eventId: string): Score {
  const voice = voices(score).find((v) => v.events.some((e) => e.id === eventId));
  if (!voice) throw new Error("Selecione uma nota ou uma pausa.");
  const index = voice.events.findIndex((e) => e.id === eventId);
  const event = voice.events[index]!;
  if (event.tuplet) throw new Error("Este evento já pertence a uma tercina.");
  const nextId = allocator(score);
  const tuplet = nextId();
  const [n, d] = event.duration;
  const duration = n % 3 === 0 ? fraction(n / 3, d) : fraction(n, d * 3);
  let start = event.start;
  const group = [0, 1, 2].map((position) => {
    const item: MusicEvent = { ...event, id: position ? nextId() : event.id, start, duration, tuplet };
    if (position) {
      delete item.text;
      if (item.kind === "note") {
        delete item.lyric;
        delete item.lyrics;
        delete item.chord;
        delete item.chordAnalysis;
        delete item.chordReview;
        delete item.diagram;
        delete item.grace;
      }
    }
    const marks = event.marks?.filter((mark) =>
      mark === "tie" || mark === "slur" ? position === 2 : position === 0,
    );
    if (marks?.length) item.marks = marks;
    else delete item.marks;
    start = sum([start, duration]);
    return item;
  });
  return replace(score, voice, [
    ...voice.events.slice(0, index),
    ...group,
    ...voice.events.slice(index + 1),
  ]);
}

type Target = { voiceId: string; start: Fraction };

/** Uma região contígua de uma única voz. O destino deve ter pausas suficientes. */
export function copyRegion(score: Score, ids: readonly string[], target: Target): Score {
  const all = voices(score);
  const selection = new Set(ids);
  const from = all.find((v) => v.events.some((e) => selection.has(e.id)));
  const to = all.find((v) => v.id === target.voiceId);
  if (!from || !to) throw new Error("Escolha a região de origem e a voz de destino.");
  const events = from.events.filter((e) => selection.has(e.id));
  const first = from.events.indexOf(events[0]!);
  if (events.length !== ids.length || events.at(-1) !== from.events[first + ids.length - 1]) {
    throw new Error("Selecione eventos consecutivos da mesma voz e compasso.");
  }
  const groups = new Map<string, string>();
  const nextId = allocator(score);
  for (const item of events) {
    if (!item.tuplet || groups.has(item.tuplet)) continue;
    if (events.filter((e) => e.tuplet === item.tuplet).length !== (item.ratio?.actual ?? 3)) {
      throw new Error(item.ratio ? "Selecione a quiáltera completa antes de copiar." : "Selecione a tercina completa antes de copiar.");
    }
    groups.set(item.tuplet, nextId());
  }
  if (events.at(-1)!.marks?.some((mark) => mark === "tie" || mark === "slur")) {
    throw new Error("Inclua a ponta da ligadura na seleção.");
  }

  const start = fraction(...target.start);
  const end = sum([start, ...events.map((e) => e.duration)]);
  const left = to.events.findIndex((e) => compare(sum([e.start, e.duration]), start) > 0);
  const right = to.events.findIndex((e) => compare(sum([e.start, e.duration]), end) >= 0);
  if (left < 0 || right < 0) throw new Error("A região ultrapassa o compasso de destino.");
  if (
    to.events.slice(left, right + 1).some((e) => e.kind !== "rest" || e.tuplet || e.marks?.length || e.text)
  ) {
    throw new Error("Destino ocupado. Escolha um trecho livre.");
  }

  const result = to.events.slice(0, left);
  const before = to.events[left]!;
  const after = to.events[right]!;
  const afterEnd = sum([after.start, after.duration]);
  if (compare(start, before.start) > 0) {
    result.push({ ...before, duration: subtract(start, before.start) });
  }
  let cursor = start;
  for (const source of events) {
    const copy = { ...structuredClone(source), id: nextId(), start: cursor };
    if (source.tuplet) copy.tuplet = groups.get(source.tuplet)!;
    result.push(copy);
    cursor = sum([cursor, source.duration]);
  }
  if (compare(end, afterEnd) < 0) {
    result.push({ ...after, id: nextId(), start: end, duration: subtract(afterEnd, end) });
  }
  return replace(score, to, [...result, ...to.events.slice(right + 1)]);
}
