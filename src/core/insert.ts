import { identifier, insertion, validateScore, type Score, type MusicEvent, type Voice } from "./model";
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
  for (const [pi, part] of score.parts.entries()) {
    for (const [mi, measure] of part.measures.entries()) {
      const vi = measure.voices.findIndex(matches);
      const voice = measure.voices[vi];
      if (!voice) continue;

      const voices = measure.voices.slice();
      voices[vi] = { ...voice, events: edit(voice) };
      const measures = part.measures.slice();
      measures[mi] = { ...measure, voices };
      const parts = score.parts.slice();
      parts[pi] = { ...part, measures };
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

  return updateVoice(score, v => v.id === parsed.voiceId, voice => {
    const index = voice.events.findIndex(event =>
      event.kind === "rest" && compare(event.start, start) <= 0 &&
      compare(end, sum([event.start, event.duration])) <= 0);
    const rest = voice.events[index];
    if (rest?.kind !== "rest") throw new Error("A nota deve caber em uma pausa disponível.");
    if (parsed.id === rest.id) throw new Error("Identificador da pausa já em uso.");

    const replacement: MusicEvent[] = [];
    if (compare(start, rest.start) > 0) {
      replacement.push({ ...rest, duration: subtract(start, rest.start) });
    }
    replacement.push({ kind: "note", id: parsed.id, midi: parsed.midi, start, duration });
    const restEnd = sum([rest.start, rest.duration]);
    if (compare(end, restEnd) < 0) {
      const id = replacement.length === 1 ? rest.id : identifier.parse(parsed.id + ":after");
      replacement.push({ ...rest, id, start: end, duration: subtract(restEnd, end) });
    }
    return [...voice.events.slice(0, index), ...replacement, ...voice.events.slice(index + 1)];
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
