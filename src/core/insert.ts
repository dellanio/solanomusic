import { collectIds, insertion, mapStaffs, staffs, validateScore, type Score, type MusicEvent, type Voice } from "./model";
import { compare, fraction, subtract, sum, type Fraction } from "./time";

export type Intent = {
  voiceId: string;
  id: string;
  start: Fraction;
  duration: Fraction;
  midi: number;
};

/** Só os objetos no caminho até a voz editada precisam de uma cópia. */
function updateVoice(score: Score, matches: (v: Voice) => boolean, edit: (v: Voice) => MusicEvent[]): Score {
  for (const part of staffs(score)) {
    for (const [mi, measure] of part.measures.entries()) {
      const vi = measure.voices.findIndex(matches);
      const voice = measure.voices[vi];
      if (!voice) continue;

      const voices = measure.voices.slice();
      voices[vi] = { ...voice, events: edit(voice) };
      const measures = part.measures.slice();
      measures[mi] = { ...measure, voices };
      const parts = mapStaffs(score, staff => staff.id === part.id ? measures : staff.measures);
      return validateScore({ ...score, parts, revision: score.revision + 1 });
    }
  }
  throw new Error("Voz ou evento inexistente.");
}

export function insert(score: Score, intent: Intent): Score {
  const parsed = insertion.parse(intent);
  const start = fraction(...parsed.start);
  const duration = fraction(...parsed.duration);
  const end = sum([start, duration]);

  const ids = collectIds(score);
  if (ids.has(parsed.id)) throw new Error("Identificador já em uso.");
  ids.add(parsed.id);

  return updateVoice(score, v => v.id === parsed.voiceId, voice => {
    const first = voice.events.findIndex(event => compare(start, sum([event.start, event.duration])) < 0);
    const last = voice.events.findIndex(event => compare(end, sum([event.start, event.duration])) <= 0);
    const left = voice.events[first];
    const right = voice.events[last];
    if (left?.kind !== "rest" || right?.kind !== "rest" ||
        voice.events.slice(first, last + 1).some(e => e.kind !== "rest")) {
      throw new Error("A nota deve caber nas pausas disponíveis.");
    }

    const replacement: MusicEvent[] = [];
    const keepLeft = compare(start, left.start) > 0;
    if (keepLeft) replacement.push({ ...left, duration: subtract(start, left.start) });
    replacement.push({ kind: "note", id: parsed.id, midi: parsed.midi, start, duration });
    const restEnd = sum([right.start, right.duration]);
    if (compare(end, restEnd) < 0) {
      let id = right.id;
      if (first === last && keepLeft) {
        let suffix = 0;
        do { id = "rest-" + suffix++; } while (ids.has(id));
      }
      replacement.push({ ...right, id, start: end, duration: subtract(restEnd, end) });
    }
    return [...voice.events.slice(0, first), ...replacement, ...voice.events.slice(last + 1)];
  });
}

function changeEvent(score: Score, id: string, edit: (event: MusicEvent) => MusicEvent) {
  return updateVoice(score, v => v.events.some(e => e.id === id),
    voice => voice.events.map(e => e.id === id ? edit(e) : e));
}

export function erase(score: Score, id: string) {
  return changeEvent(score, id, event => {
    if (event.kind !== "note") throw new Error("Selecione uma nota.");
    return { id, kind: "rest", start: event.start, duration: event.duration, hidden: false };
  });
}

export function setRestHidden(score: Score, id: string, hidden: boolean) {
  return changeEvent(score, id, event => {
    if (event.kind !== "rest") throw new Error("Selecione uma pausa.");
    return { ...event, hidden };
  });
}
