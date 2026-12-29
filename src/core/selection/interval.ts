import type { Measure, MusicEvent, Staff, Voice } from "../model";
import { measureLabel } from "../measures";
import { compare, fraction, subtract, sum, type Fraction } from "../time";
import type { Place } from "./region";

export const zero: Fraction = [0, 1];
export const newId = () => crypto.randomUUID();
export const finish = (e: MusicEvent) => sum([e.start, e.duration]);
export const length = (bar: Measure) => fraction(...(bar.pickup ?? bar.meter));
export const rest = (duration: Fraction): MusicEvent =>
  ({ kind: "rest", id: newId(), start: zero, duration, hidden: false });
export const isLink = (mark: string) => mark === "tie" || mark === "slur";
export const linked = (e: MusicEvent | undefined) => !!e?.marks?.some(isLink);

type Segment = { index: number; start: Fraction; end: Fraction; offset: Fraction };
export type Entry = { event: MusicEvent; offset: Fraction; languages: Voice["lyricLanguages"] };
export type Slice = Segment & { voice: Voice; before: MusicEvent[]; after: MusicEvent[] };
export type Window = { slices: Slice[]; entries: Entry[]; detached: boolean };

function point(staff: Staff, p: Place) {
  const bar = staff.measures[p.index];
  if (!bar || !Number.isInteger(p.index)) throw new Error("Compasso fora da grade.");
  const offset = fraction(...p.at);
  if (compare(offset, length(bar)) > 0) throw new Error("A fração ultrapassa o compasso " + measureLabel(staff.measures, p.index) + ".");
  return offset;
}

/** Frações relativas só aos compassos afetados. O fim é exclusivo. */
export function distance(staff: Staff, from: Place, to: Place): Fraction {
  const start = point(staff, from);
  const end = point(staff, to);
  if (from.index > to.index || (from.index === to.index && compare(start, end) >= 0)) {
    throw new Error("O fim deve estar depois do início da região.");
  }
  if (from.index === to.index) return subtract(end, start);
  const spans = [subtract(length(staff.measures[from.index]!), start)];
  for (let i = from.index + 1; i < to.index; i++) spans.push(length(staff.measures[i]!));
  const total = sum([...spans, end]);
  if (!total[0]) throw new Error("A região deve ter duração positiva.");
  return total;
}

export function segments(staff: Staff, from: Place, duration: Fraction) {
  const result: Segment[] = [];
  let start = point(staff, from);
  let offset = zero;
  for (let index = from.index; compare(offset, duration) < 0; index++) {
    const bar = staff.measures[index];
    if (!bar) throw new Error("A região ultrapassa o fim da obra.");
    const capacity = length(bar);
    const stop = sum([start, subtract(duration, offset)]);
    const end = compare(stop, capacity) < 0 ? stop : capacity;
    if (compare(start, end) < 0) result.push({ index, start, end, offset });
    offset = sum([offset, subtract(end, start)]);
    start = zero;
  }
  return result;
}

/** O recorte temporal só divide pausas livres. Filtros de sinais trabalham
 * pelos instantes de ataque e não precisam cortar o ritmo de nenhuma voz. */
export function readWindow(
  staff: Staff, voiceIndex: number, spans: Segment[], mode: "whole" | "detach" | "signs" = "whole",
): Window {
  const entries: Entry[] = [];
  const slices: Slice[] = [];
  let detached = false;
  for (const span of spans) {
    const { index, start, end, offset } = span;
    const voice = staff.measures[index]!.voices[voiceIndex];
    if (!voice) throw new Error("Não há voz " + (voiceIndex + 1) + " no compasso " + measureLabel(staff.measures, index) + ".");
    const before: MusicEvent[] = [], after: MusicEvent[] = [];
    const groups = new Map<string, Entry[]>();
    for (const e of voice.events) {
      const stop = finish(e);
      if (compare(stop, start) <= 0) { before.push(e); continue; }
      if (compare(e.start, end) >= 0) { after.push(e); continue; }
      if (mode === "whole" && e.tuplet && e.tuplet === before.at(-1)?.tuplet) {
        throw new Error("A região começa dentro de uma quiáltera. Inclua o grupo inteiro ou reveja o recorte.");
      }
      const left = compare(e.start, start) < 0;
      const right = compare(stop, end) > 0;
      let event = e;
      if (mode === "signs") {
        if (left) continue;
      } else if (left || right) {
        if (e.tuplet) throw new Error("O corte atravessa um evento de quiáltera. Escolha o limite entre figuras.");
        if (e.kind === "note") throw new Error("O corte atravessa uma nota. Divida a nota ou ajuste os limites.");
        if (e.text || e.marks?.length || e.beam) throw new Error("O corte atravessa uma pausa com sinais.");
        if (left) before.push({ ...e, duration: subtract(start, e.start) });
        if (right) after.push({ ...e, id: newId(), start: end, duration: subtract(stop, end) });
        const onset = left ? start : e.start;
        event = { ...e, id: left ? newId() : e.id, start: onset, duration: subtract(right ? end : stop, onset) };
      }
      const item = { event, offset: sum([offset, subtract(event.start, start)]), languages: voice.lyricLanguages };
      entries.push(item);
      if (e.tuplet && mode !== "signs") {
        if (!groups.has(e.tuplet)) groups.set(e.tuplet, []);
        groups.get(e.tuplet)!.push(item);
      }
    }
    for (const members of groups.values()) {
      const first = members[0]!.event;
      if (members.length === (first.ratio?.actual ?? 3) &&
          members.every((item, i) => !i || !compare(item.event.start, finish(members[i - 1]!.event)))) continue;
      if (mode !== "detach") throw new Error("A região corta uma quiáltera. Inclua o grupo inteiro ou reveja o recorte.");
      detached = true;
      for (const member of members) {
        member.event = { ...member.event };
        delete member.event.tuplet;
        delete member.event.ratio;
      }
    }
    slices.push({ ...span, before, after, voice });
  }
  return { slices, entries, detached };
}

export function previous(staff: Staff, v: number, first: Slice) {
  if (first.before.length) return { index: first.index, event: first.before.at(-1)! };
  const event = staff.measures[first.index - 1]?.voices[v]?.events.at(-1);
  return event && { index: first.index - 1, event };
}

export function unlink(e: MusicEvent) {
  const copy = { ...e };
  const marks = e.marks?.filter(mark => !isLink(mark));
  if (marks?.length) copy.marks = marks;
  else delete copy.marks;
  return copy;
}
