import type { MusicEvent, Voice } from "../model";
import { compare, subtract, sum, type Fraction } from "../time";
import { isLink, newId, rest, unlink, type Entry, type Window } from "./interval";
import type { Changes } from "./layers";

type Save = (index: number, voice: Voice) => void;

function language(voice: Voice, item: Entry) {
  const note = item.event;
  if (!item.languages || note.kind !== "note") return;
  const words = note.lyrics ?? [note.lyric];
  for (const [i, lang] of item.languages.entries()) {
    if (!lang || !words[i]) continue;
    const langs = voice.lyricLanguages ??= [];
    if (langs[i] && langs[i]!.toLowerCase() !== lang.toLowerCase()) {
      throw new Error("Há idiomas diferentes na mesma estrofe. Use outra voz ou retire a letra do filtro.");
    }
    while (langs.length < i) langs.push(null);
    langs[i] = lang;
  }
}

function draft(original: Voice): Voice {
  const result = { ...original, events: [] as MusicEvent[] };
  if (original.lyricLanguages) result.lyricLanguages = original.lyricLanguages.slice();
  return result;
}

/** Só sinais, sem trocar a identidade, a altura ou a duração das notas de apoio. */
export function writeSigns(target: Window, stats: Changes, save: Save) {
  const changes = new Map(target.entries.filter(item => stats.ids.has(item.event.id)).map(item => [item.event.id, item]));
  for (const slice of target.slices) {
    if (!slice.voice.events.some(e => changes.has(e.id))) continue;
    const voice = draft(slice.voice);
    for (const old of slice.voice.events) {
      const item = changes.get(old.id);
      if (item) language(voice, item);
      voice.events.push(item?.event ?? old);
    }
    save(slice.index, voice);
  }
}

function split(e: MusicEvent, head: Fraction) {
  const tail = subtract(e.duration, head);
  if (e.tuplet) throw new Error("A quiáltera atravessaria uma barra de compasso no destino.");
  if (e.kind === "rest") return [{ ...e, duration: head }, { ...rest(tail), hidden: e.hidden }] as const;
  const continuation = { ...e, duration: tail, id: newId() };
  for (const key of ["text", "lyric", "lyrics", "chord", "chordAnalysis", "diagram", "chordReview",
    "grace", "marks", "gate", "beam"]) Reflect.deleteProperty(continuation, key);
  const outgoing = e.marks?.filter(isLink);
  if (outgoing?.length) continuation.marks = outgoing;
  const marks = [...(unlink(e).marks ?? []), "tie"];
  return [{ ...e, duration: head, marks }, continuation] as const;
}

/** Distribuir em ordem pelas barras já existentes. Uma continuação nunca
 * cria outro ataque de letra, cifra ou apojatura. */
export function writeTimeline(target: Window, items: Entry[], stats: Changes, save: Save) {
  let index = 0;
  let tail: MusicEvent | undefined;
  for (const slice of target.slices) {
    const voice = draft(slice.voice);
    voice.events.push(...slice.before);
    let cursor = slice.start;
    while (compare(cursor, slice.end) < 0) {
      const item = items[index];
      if (!item) throw new Error("A duração não preenche o trecho de destino.");
      let event: MusicEvent = { ...(tail ?? item.event), start: cursor };
      const available = subtract(slice.end, cursor);
      if (!tail) language(voice, item);
      if (compare(event.duration, available) > 0) {
        [event, tail] = split(event, available);
      } else {
        tail = undefined;
        index++;
      }
      voice.events.push(event);
      stats.ids.add(event.id);
      cursor = sum([cursor, event.duration]);
      if (!compare(cursor, slice.end) && event.tuplet && event.tuplet === items[index]?.event.tuplet) {
        throw new Error("A quiáltera ficaria dividida entre dois compassos de destino.");
      }
    }
    voice.events.push(...slice.after);
    save(slice.index, voice);
  }
  if (index !== items.length || tail) throw new Error("A duração excede o trecho de destino.");
}
