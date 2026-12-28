import type { Measure, MusicEvent } from "../../core/model";
import { compare, fraction, type Fraction } from "../../core/time";
import { emptyCounts, type Counts } from "./diff";
import { child, type Node } from "./xml-nodes";
import type { Context } from "./xml-notes";
import { pitch } from "./xml-values";

const labels = {
  anchors: "Âncora de nota ou pausa",
  durations: "Duração de nota ou pausa",
  pitches: "Altura em som real",
  directions: "Âncora de indicação",
  measureLengths: "Duração do compasso",
};

type Check = keyof typeof labels;
type Counter = { checked: number; changed: number };
export type Difference = {
  kind: Check; measure: number; staff: number; voice?: number;
  source: string; result: string;
};
export type PartReview = {
  name: string;
  source: Counts;
  result: Counts;
  checks: Record<Check, Counter>;
  issues: Difference[];
  omitted: number;
};

export function partReview(name: string, measures: number): PartReview {
  const counter = () => ({ checked: 0, changed: 0 });
  return {
    name, source: { ...emptyCounts(), measures, parts: 1 }, result: emptyCounts(),
    checks: { anchors: counter(), durations: counter(), pitches: counter(),
      directions: counter(), measureLengths: counter() },
    issues: [], omitted: 0,
  };
}

type Tone = { start: Fraction; duration: Fraction; midi?: number };
type Row = {
  staff: number; voice: number; kind: "rest" | "grace" | "note";
  before: Tone[]; after: Tone[];
};
const zero: Fraction = [0, 1];
const position = (f: Fraction | undefined) => f ? fraction(...f).join("/") : "—";

/** A ficha transitória guarda apenas um compasso. Cada voz é comparada em
 * ordem musical. Uma pausa gerada para preencher espaço não é nota de origem.
 * O número de amostras visíveis é limitado, os totais continuam completos. */
export function reviewMeasure(part: PartReview, index: number, context: Context) {
  const rows = new Map<string, Row>();
  function row(staff: number, voice: number, kind: Row["kind"]) {
    const key = staff + "/" + voice + "/" + kind;
    let value = rows.get(key);
    if (!value) {
      value = { staff, voice, kind, before: [], after: [] };
      rows.set(key, value);
    }
    return value;
  }

  function check(kind: Check, source: string, result: string, staff: number, voice?: number) {
    const counter = part.checks[kind];
    counter.checked++;
    if (source === result) return;
    counter.changed++;
    if (part.issues.length >= 16) { part.omitted++; return; }
    part.issues.push({ kind, measure: index + 1, staff: staff + 1,
      ...(voice !== undefined ? { voice: voice + 1 } : {}), source, result });
    context.warn(labels[kind] + " — origem " + source + ", cópia " + result + ".");
  }

  function direction(staff: number, expected: Fraction, event: MusicEvent | undefined) {
    check("directions", position(expected), position(event?.start), staff);
  }

  function capture(node: Node, staff: number, voice: number, start: Fraction, duration: Fraction) {
    const kind = child(node, "rest") ? "rest" : child(node, "grace") ? "grace" : "note";
    if (kind === "rest" && node.attrs["print-object"] === "no") return;
    const item: Tone = { start, duration };
    // Ler a altura escrita e o instrumento na origem antes de combinar
    // acordes e apojaturas. A comparação da cópia usa a chave MIDI armazenada.
    const written = child(node, "pitch");
    if (written) item.midi = pitch(written) - context.profile.writtenOffset;
    else if (kind !== "rest") {
      const id = child(node, "instrument")?.attrs.id;
      const drum = id ? context.sounds.get(id) :
        context.sounds.size === 1 ? context.sounds.values().next().value : undefined;
      if (drum) item.midi = drum.midi;
    }
    row(staff, voice, kind).before.push(item);
  }

  function finish(bars: Measure[], extent: Fraction) {
    check("measureLengths", position(extent), position(bars[0]!.pickup ?? bars[0]!.meter), 0);
    for (const [staff, bar] of bars.entries()) for (const [voice, line] of bar.voices.entries()) {
      for (const event of line.events) {
        const { start, duration } = event;
        if (event.kind === "rest") {
          if (!event.hidden) row(staff, voice, "rest").after.push({ start, duration });
          continue;
        }
        for (const midi of event.grace ?? []) row(staff, voice, "grace").after.push({ start, duration: zero, midi });
        for (const midi of [event.midi, ...(event.extra ?? [])]) row(staff, voice, "note").after.push({ start, duration, midi });
      }
    }
    for (const { before, after, staff, voice, kind } of rows.values()) {
      before.sort((a, b) => compare(a.start, b.start));
      for (let i = 0; i < Math.max(before.length, after.length); i++) {
        const a = before[i], b = after[i];
        check("anchors", position(a?.start), position(b?.start), staff, voice);
        if (kind !== "grace") check("durations", position(a?.duration), position(b?.duration), staff, voice);
        if (kind !== "rest") check("pitches", String(a?.midi ?? "—"), String(b?.midi ?? "—"), staff, voice);
      }
    }
  }
  return { direction, capture, finish };
}
