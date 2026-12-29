import type { Measure, MusicEvent } from "../../core/model";
import { compare, fraction, type Fraction } from "../../core/time";
import { countSigns, emptyCounts, type Counts } from "./diff";
import { child, type Node } from "./xml-nodes";
import type { Context } from "./xml-notes";
import { pitch } from "./xml-values";
import { remember, type Check, type Difference, type PartReview, type PercussionEntry } from "./review";

const labels = {
  anchors: "Âncora de nota ou pausa",
  durations: "Duração de nota ou pausa",
  pitches: "Altura em som real",
  directions: "Âncora de indicação",
  measureLengths: "Duração do compasso",
  links: "Vínculos de sinais",
};

const perStaff = ["chords", "lyrics", "dynamics", "tabs"] as const;
type LinkField = NonNullable<Difference["field"]>;

type Tone = { start: Fraction; duration: Fraction; midi?: number; drum?: string; hit?: string | null };
type Row = {
  staff: number; voice: number; kind: "rest" | "grace" | "note";
  before: Tone[]; after: Tone[];
};
const zero: Fraction = [0, 1];
const position = (f: Fraction | undefined) => f ? fraction(...f).join("/") : "—";

/** As ligaduras podem terminar em outra barra. Conferir seus extremos
 * quando as vozes da parte estão completas, sempre no local da origem. */
export function reviewLink(part: PartReview, index: number, staff: number, field: LinkField,
    before: number, after: number, voice?: number) {
  if (!before && !after) return;
  const counter = part.checks.links;
  counter.checked++;
  if (before === after) return;
  counter.changed++;
  remember(part, { kind: "links", field, measure: index + 1, staff: staff + 1,
    ...(voice !== undefined ? { voice: voice + 1 } : {}), source: String(before), result: String(after) });
}

/** A ficha transitória guarda apenas um compasso. Cada voz é comparada em
 * ordem musical. Uma pausa gerada para preencher espaço não é nota de origem.
 * O número de amostras visíveis é limitado, os totais continuam completos. */
export function reviewMeasure(part: PartReview, index: number, context: Context) {
  const initial = { ...context.source };
  const rows = new Map<string, Row>();
  const signs = new Map<number, Counts>();
  const drums = new WeakMap<Node, Tone>();
  function resolveHit(node: Node, id: string | undefined) {
    const tone = drums.get(node);
    if (tone) tone.hit = id ?? null;
  }

  // Uma indicação com deslocamento pode aparecer antes ou depois das notas.
  // Somar sua ocorrência na pauta de origem quando o leitor a encontra,
  // antes de resolver o apoio, reunir acordes ou descartar duplicações.
  function observe(staff: number, read: () => void) {
    const { chords, lyrics, dynamics, tabs } = context.source;
    read();
    const current = signs.get(staff) ?? emptyCounts();
    current.chords += context.source.chords - chords;
    current.lyrics += context.source.lyrics - lyrics;
    current.dynamics += context.source.dynamics - dynamics;
    current.tabs += context.source.tabs - tabs;
    signs.set(staff, current);
  }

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
    if (remember(part, { kind, measure: index + 1, staff: staff + 1,
      ...(voice !== undefined ? { voice: voice + 1 } : {}), source, result })) {
      context.warn(labels[kind] + " — origem " + source + ", cópia " + result + ".");
    }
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
      if (drum) {
        item.midi = drum.midi;
        item.drum = drum.name;
        drums.set(node, item);
      }
    }
    row(staff, voice, kind).before.push(item);
  }

  function finish(bars: Measure[], extent: Fraction, voices: number) {
    const source = part.measures[index]!.source;
    for (const key of Object.keys(initial) as (keyof Counts)[]) {
      if (key !== "parts" && key !== "measures") source[key] = context.source[key] - initial[key];
    }
    source.voices = voices;
    check("measureLengths", position(extent), position(bars[0]!.pickup ?? bars[0]!.meter), 0);
    for (const [staff, bar] of bars.entries()) {
      const before = signs.get(staff) ?? emptyCounts();
      const after = emptyCounts();
      for (const [voice, line] of bar.voices.entries()) for (const event of line.events) {
        countSigns(event, after);
        const { start, duration } = event;
        if (event.kind === "rest") {
          if (!event.hidden) row(staff, voice, "rest").after.push({ start, duration });
          continue;
        }
        for (const midi of event.grace ?? []) row(staff, voice, "grace").after.push({ start, duration: zero, midi });
        const written = row(staff, voice, "note").after;
        written.push({ start, duration, midi: event.midi, hit: event.hit ?? null });
        for (const midi of event.extra ?? []) written.push({ start, duration, midi });
      }
      for (const field of perStaff) reviewLink(part, index, staff, field, before[field], after[field]);
    }
    const percussion = new Map<string, PercussionEntry>();
    for (const { before, after, staff, voice, kind } of rows.values()) {
      let requested = 0;
      let mapped = 0;
      before.sort((a, b) => compare(a.start, b.start));
      for (let i = 0; i < Math.max(before.length, after.length); i++) {
        const a = before[i], b = after[i];
        check("anchors", position(a?.start), position(b?.start), staff, voice);
        if (kind !== "grace") check("durations", position(a?.duration), position(b?.duration), staff, voice);
        if (kind !== "rest") check("pitches", String(a?.midi ?? "—"), String(b?.midi ?? "—"), staff, voice);

        if (!a?.drum || a.midi === undefined) continue;
        requested++;
        // A nota principal guarda seu vínculo explícito. Acordes e
        // ornamentos usam a tecla do mapa. Uma tecla repetida com cabeça
        // diferente não deve se apropriar do vínculo de outro golpe.
        const target = a.hit && b?.midi === a.midi && (b.hit === undefined || b.hit === a.hit) ?
          context.profile.kit?.find(hit => hit.id === a.hit && hit.midi === b.midi) : undefined;
        if (target) mapped++;
        const key = JSON.stringify([staff, voice, a.drum, a.midi, b?.midi, target?.id]);
        const entry = percussion.get(key);
        if (entry) entry.count++;
        else percussion.set(key, {
          staff: staff + 1, voice: voice + 1, name: a.drum, midi: a.midi, result: b?.midi ?? null, count: 1,
          linked: !!target, ...(target ? { line: target.line, head: target.head } : {}),
        });
      }
      reviewLink(part, index, staff, "hits", requested, mapped, voice);
    }
    if (percussion.size) part.measures[index]!.percussionMap = [...percussion.values()];
  }
  return { direction, capture, finish, observe, resolveHit };
}
