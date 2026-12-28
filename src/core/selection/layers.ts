import { transposeHarmony } from "../harmony";
import { checkRange, type Instrument } from "../instruments/profile";
import { chordTabs } from "../instruments/tab";
import { isMeasureSign } from "../measure-signs";
import { unpitched } from "../pitch";
import type { MusicEvent } from "../model";
import { isLink, newId, type Entry } from "./interval";
import type { Layer, RegionPreview } from "./region";

export const layers: Layer[] = ["notes", "text", "chords", "articulations", "dynamics"];
export type Changes = {
  warnings: Set<string>; confirm: boolean; replaced: number;
  sounds: RegionPreview["sounds"]; ids: Set<string>;
};

const dynamics = new Set(["pppp", "ppp", "pp", "p", "mp", "mf", "f", "ff", "fff", "ffff", "sfz", "fp",
  "cresc", "dim", "crescendo", "diminuendo"]);
const layerOf = (m: string): Layer => isLink(m) || m.startsWith("program:") ||
  m === "appoggiatura" || m === "acciaccatura"
  ? "notes" : dynamics.has(m) ? "dynamics" : "articulations";
const fields = {
  text: ["text", "lyric", "lyrics"],
  chords: ["chord", "chordAnalysis", "chordReview", "diagram"],
} as const;
const hasData = (e: MusicEvent, layer: Layer) =>
  (layer === "text" || layer === "chords") ? fields[layer].some(k => Object.hasOwn(e, k)) :
  e.marks?.some(m => !isMeasureSign(m) && layerOf(m) === layer);

export function guardJumps(entries: Entry[]) {
  if (entries.some(item => item.event.marks?.some(m => isMeasureSign(m)))) {
    throw new Error("A região contém um sinal de salto. Preserve a marca antes de substituir ou mover o trecho.");
  }
}

function strip(event: MusicEvent, wanted: Set<Layer>) {
  for (const layer of ["text", "chords"] as const) {
    if (!wanted.has(layer)) for (const key of fields[layer]) Reflect.deleteProperty(event, key);
  }
  const keep = event.marks?.filter(m => !isMeasureSign(m) && wanted.has(layerOf(m)));
  if (keep?.length) event.marks = keep;
  else delete event.marks;
}

function checkAnchor() {
  throw new Error("Falta uma nota de apoio no mesmo instante. Reveja o ritmo ou os filtros da região.");
}

/** Mesclagem por tempo exato. Não mover uma letra ou cifra para o ataque mais próximo. */
export function overlay(source: Entry[], dest: Entry[], wanted: Layer[], stats: Changes, delta = 0) {
  const slots = new Map(dest.map(item => [item.offset.join("/"), item]));
  for (const item of source) {
    const payload = wanted.filter(k => k !== "notes" && hasData(item.event, k));
    if (!payload.length) continue;
    const match = slots.get(item.offset.join("/"));
    if (!match) return checkAnchor();
    const event = { ...match.event };
    for (const layer of payload) {
      if (hasData(event, layer)) stats.confirm = true;
      if (layer === "text" || layer === "chords") {
        for (const key of fields[layer]) {
          const value: unknown = Reflect.get(item.event, key);
          if (value === undefined) Reflect.deleteProperty(event, key);
          else {
            if (key !== "text" && event.kind === "rest") return checkAnchor();
            Reflect.set(event, key, structuredClone(value));
          }
        }
        if (layer === "text") match.languages = item.languages;
        else if (event.kind === "note" && delta) {
          transposeHarmony(event, delta);
          if (event.chordReview) stats.warnings.add("Confira a cifra e a digitação após a mudança de altura.");
        }
      } else {
        const marks = (event.marks ?? []).filter(m => isMeasureSign(m) || layerOf(m) !== layer);
        event.marks = [...marks, ...item.event.marks!.filter(m => !isMeasureSign(m) && layerOf(m) === layer)];
      }
    }
    match.event = event;
    stats.ids.add(event.id);
  }
}

function pitches(e: Extract<MusicEvent, { kind: "note" }>, from: Instrument, to: Instrument,
  delta: number, stats: Changes) {
  if (unpitched(from) !== unpitched(to)) {
    throw new Error("A cópia entre percussão e uma pauta com altura exige escolher o golpe de destino.");
  }
  if (unpitched(to)) {
    const head = e.head ?? "normal";
    const matches = to.kit?.filter(hit => hit.midi === e.midi && hit.head === head) ?? [];
    const match = matches.find(hit => hit.id === e.hit) ?? (matches.length === 1 ? matches[0] : undefined);
    if ((e.hit || to.kit) && !match) throw new Error("O golpe não tem correspondência única no mapa de destino.");
    if (match) e.hit = match.id;
    for (const n of [...(e.extra ?? []), ...(e.grace ?? [])]) {
      if (to.kit && !to.kit.some(hit => hit.midi === n)) throw new Error("Golpe ausente no mapa de destino.");
    }
    return;
  }
  function shift(midi: number) {
    const n = midi + delta;
    if (n < 0 || n > 127) throw new Error("A escrita pretendida ultrapassa a extensão MIDI.");
    if (!to.strings && checkRange(to, n) !== "inside") stats.warnings.add("Altura fora da extensão de referência de " + to.name + ".");
    if (stats.sounds.length < 128) stats.sounds.push({ from: midi, to: n, written: n + to.writtenOffset });
    else stats.warnings.add("A prévia de alturas mostra as primeiras 128 notas.");
    return n;
  }
  e.midi = shift(e.midi);
  if (e.extra) e.extra = e.extra.map(shift);
  if (e.grace) e.grace = e.grace.map(shift);
  if (to.writtenOffset + delta !== from.writtenOffset) delete e.accidental;
  if (to.strings) {
    const [first, ...others] = chordTabs(to, e);
    if (!first || others.some(p => !p)) throw new Error("Digitação impossível na TAB. Confira as cordas do destino.");
    e.tab = first;
    if (others.length) e.extraTabs = others;
    else delete e.extraTabs;
  } else {
    if (e.tab || e.extraTabs) stats.warnings.add("A pauta de destino não tem TAB. A cópia mantém as alturas sem a digitação.");
    delete e.tab;
    delete e.extraTabs;
  }
  if (delta && e.chord) transposeHarmony(e, delta);
  if (e.chordReview || (e.diagram && (e.diagram.strings.join() !== to.strings?.join() || e.diagram.capo !== (to.capo ?? 0)))) {
    stats.warnings.add("Confira a cifra e a digitação no instrumento de destino.");
  }
}

export function duplicate(
  entries: Entry[], from: Instrument, to: Instrument, wanted: Set<Layer>, delta: number, stats: Changes,
) {
  const result: Entry[] = [];
  let oldGroup: string | undefined;
  let group = "";
  for (const item of entries) {
    const event = structuredClone(item.event);
    event.id = newId();
    if (event.tuplet && oldGroup !== event.tuplet) group = newId();
    oldGroup = event.tuplet;
    if (event.tuplet) event.tuplet = group;
    if (event.marks?.some(isMeasureSign))
      stats.warnings.add("Os sinais de salto, casas e repetições permanecem apenas na origem.");
    strip(event, wanted);
    if (event.kind === "note") pitches(event, from, to, delta, stats);
    result.push({ event, offset: item.offset, languages: wanted.has("text") ? item.languages : undefined });
  }
  return result;
}
