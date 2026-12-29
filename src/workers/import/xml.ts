import { pianoVoiceOwner, xmlVoiceLimit } from "../xml-voices";
import { parseProject, type Override, type Project } from "../../core/archive";
import type { Measure, MusicEvent } from "../../core/model";
import { keyFor } from "../../layout/part";
import { compare, fraction, subtract, sum, type Fraction } from "../../core/time";
import { countPart, countProject, diff, emptyCounts, type Counts, type XmlReport } from "./diff";
import { partReview, type PartReview } from "./review";
import { checkStructure } from "./xml-structure";
import { reviewLink, reviewMeasure } from "./xml-review";
import { inspectArchive, type XmlFormat } from "./limits";
import { barline, directions } from "./xml-directions";
import { lyricDefaults, planVerses } from "./xml-lyrics";
import { XmlError, all, child, integer, invalid, over, required, tree, value, type Node } from "./xml-nodes";
import { annotations, chordTone, countNote, mark, readInstrument, readPitch, readTuning, type Context } from "./xml-notes";
import { major, minor, normalTypes, readClef, tabPlayback, warnings, type Warn } from "./xml-values";

export type ImportedXml = {
  project: Project; format: XmlFormat; version: string; report: XmlReport & { parts: PartReview[] };
};
type Part = Project["score"]["parts"][number];
type SourcePart = { meta: Node; measures: Node[] };
type Staff = { measures: Measure[]; voices: Map<string, number> };
type State = { meter: Fraction; groups?: number[]; nextNumber: number; divisions: number; staves: Staff[] };

// Normalizar as duas organizações sem duplicar a árvore de notas.
function parts(root: Node) {
  const timewise = root.name === "score-timewise";
  checkStructure(root, timewise);
  const list = new Map<string, SourcePart>();
  for (const meta of all(required(root, "part-list"), "score-part")) {
    if (!meta.attrs.id || list.has(meta.attrs.id)) invalid("Identificação de parte ausente ou repetida.");
    if (list.size >= 128) over("Partes demais no documento.");
    list.set(meta.attrs.id, { meta, measures: [] });
  }
  const get = (node: Node) => list.get(node.attrs.id ?? "") ?? invalid("Parte sem cadastro.");
  if (timewise) {
    let index = 0;
    for (const measure of all(root, "measure")) {
      const items = all(measure, "part");
      if (items.length !== measure.children.length) invalid("Elemento fora da parte no compasso " + (index + 1) + ".");
      if (items.length !== list.size) invalid("Parte ausente em compasso timewise.");
      for (const node of items) {
        const part = get(node);
        if (part.measures.length !== index) invalid("Parte repetida em compasso timewise.");
        part.measures.push({ ...measure, children: node.children });
      }
      index++;
    }
  } else {
    for (const node of all(root, "part")) {
      const part = get(node);
      if (part.measures.length) invalid("Parte repetida.");
      part.measures = all(node, "measure");
      if (part.measures.length !== node.children.length) invalid("Elemento fora de um compasso na parte " + node.attrs.id + ".");
      if (!part.measures.length) invalid("Parte sem compassos.");
    }
  }
  const result = [...list.values()];
  const count = result[0]?.measures.length;
  if (!count || result.some(p => p.measures.length !== count)) invalid("Parte ausente ou quantidade de compassos divergente.");
  if (count * result.length > 20000) over("Compassos demais no documento.");
  return result;
}

function staffIndex(input: string | undefined, state: State) {
  return integer(input ?? "1", 1, state.staves.length, "pauta") - 1;
}

// A transposição vale desde o início da barra, mesmo quando o arquivo
// distribui as indicações iniciais em mais de um grupo de atributos.
function transpose(input: Node, bars: Measure[], index: number, { profile }: Context) {
  const values = all(input, "attributes").flatMap(attrs => all(attrs, "transpose"));
  if (values.length > 1) invalid("Transposição por pauta ou repetida incompatível.");
  const item = values[0];
  if (!item) return;
  if ((item.attrs.number && bars.length > 1) || child(item, "double")) invalid("Transposição por pauta incompatível.");
  const chromatic = integer(value(item, "chromatic"), -48, 48, "transposição");
  const octave = integer(value(item, "octave-change") ?? "0", -4, 4, "transposição de oitava");
  const offset = -(chromatic + 12 * octave);
  if (Math.abs(offset) > 48 || (index && profile.writtenOffset !== offset)) invalid("Mudança de transposição incompatível.");
  // Subtrair a transposição nula pode produzir -0, que muda após serializar.
  profile.writtenOffset = offset || 0;
  const steps = value(item, "diatonic");
  if (steps !== undefined) {
    const distance = -(integer(steps, -60, 60, "intervalo diatônico") + 7 * octave);
    if (Math.abs(distance) > 32 || (index && profile.writtenDiatonic !== distance)) {
      invalid("Intervalo diatônico incompatível.");
    }
    profile.writtenDiatonic = distance || 0;
  }
}

function attributes(node: Node, bars: Measure[], index: number, state: State, context: Context) {
  const { profile, warn } = context;
  const divisions = value(node, "divisions");
  if (divisions !== undefined) state.divisions = integer(divisions, 1, 1000000, "divisions");
  if (child(node, "staves") && integer(value(node, "staves"), 1, 4, "pautas") !== bars.length) {
    invalid("Mudança da quantidade de pautas incompatível.");
  }
  if (child(node, "time")) {
    const meter = required(node, "time");
    const parts = required(meter, "beats").text.trim().split("+");
    if (parts.length > 64) invalid("Mais de 64 grupos de pulsação.");
    const groups = parts.map(n => integer(n.trim(), 1, parts.length === 1 ? 1024 : 64, "numerador do compasso"));
    const unit = integer(required(meter, "beat-type").text.trim(), 1, 1024, "denominador do compasso");
    state.meter = [groups.reduce((a, b) => a + b, 0), unit];
    if (groups.length > 1) state.groups = groups;
    else delete state.groups;
    for (const bar of bars) bar.meter = state.meter;
  }
  for (const clef of all(node, "clef")) {
    const i = staffIndex(clef.attrs.number, state);
    const code = readClef(clef, warn);
    bars[i]!.clef = code;
    if (i === 0 && index === 0) profile.clef = code;
  }
  for (const details of all(node, "staff-details")) readTuning(details, context);
  // A armadura vem antes de transpose no XML. Aplicar o intervalo já conhecido.
  for (const item of all(node, "key")) {
    const mode = value(item, "mode") ?? "major";
    const fifths = integer(value(item, "fifths"), -7, 7, "armadura");
    if (mode !== "minor" && mode !== "major") warn("Confira o modo da armadura.");
    const targets = item.attrs.number ? [bars[staffIndex(item.attrs.number, state)]!] : bars;
    const written = (mode === "minor" ? minor : major)[fifths + 7]!;
    const real = keyFor(written, profile.percussion ? 0 : -profile.writtenOffset);
    for (const bar of targets) bar.key = real;
  }
  for (const item of node.children) {
    if (!["divisions", "staves", "time", "key", "clef", "staff-details", "transpose"].includes(item.name)) {
      warn("Atributo sem equivalente — " + item.name + ".");
    }
  }
}

function duration(node: Node, state: State) {
  const units = integer(required(node, "duration").text.trim(), 1, 100000000, "duração");
  return fraction(units, 4 * state.divisions);
}

function complete(events: MusicEvent[], total: Fraction, id: () => string) {
  const filled: MusicEvent[] = [];
  let start: Fraction = [0, 1];
  function gap(until: Fraction) {
    if (compare(start, until) > 0) invalid("Sobreposição de notas na mesma voz.");
    if (compare(start, until) < 0) {
      filled.push({ id: id(), kind: "rest", hidden: true, start, duration: subtract(until, start) });
    }
  }
  for (const e of events.sort((a, b) => compare(a.start, b.start))) {
    gap(e.start);
    filled.push(e);
    start = sum([e.start, e.duration]);
  }
  gap(total);
  return { id: id(), events: filled };
}

type Ratio = NonNullable<MusicEvent["ratio"]>;
type Group = { events: MusicEvent[]; ratio: Ratio; marked: boolean; explicit: boolean };
type Lane = { events: MusicEvent[]; grace: number[]; slash: boolean; group?: Group; languages: (string | null)[] };

/** Só consolidar grupos locais, completos e uniformes. Se a notação não couber
 * no modelo, as frações originais ainda são a autoridade para os ataques. */
function tuplet(node: Node, lane: Lane, event: MusicEvent, { warn, id }: Context) {
  const change = child(node, "time-modification");
  function discard() {
    delete lane.group;
    warn("Quiáltera incompleta, mista ou sem equivalente. Durações preservadas.");
  }
  if (!change) {
    if (lane.group) discard();
    return;
  }
  const notation = all(node, "notations").flatMap(group => all(group, "tuplet"));
  const starts = notation.some(n => n.attrs.type === "start");
  const stops = notation.some(n => n.attrs.type === "stop");
  const actual = Number(value(change, "actual-notes"));
  const normal = Number(value(change, "normal-notes"));
  const written = value(change, "normal-type");
  const figure = written ?? value(node, "type");
  const [n, d] = event.duration;
  const unit = figure ? 2 ** normalTypes.indexOf(figure) : (d * normal) / (n * actual);
  if (notation.length > 1 || !Number.isInteger(actual) || actual < 2 || actual > 32 ||
      !Number.isInteger(normal) || normal < 1 || normal > 32 || child(change, "normal-dot") ||
      !Number.isInteger(unit) || unit < 1 || unit > 128 || !Number.isInteger(Math.log2(unit)) ||
      compare(event.duration, [normal, unit * actual])) {
    discard();
    return;
  }
  const previous = lane.group?.ratio;
  const last = lane.group?.events.at(-1);
  if (previous && (starts || previous.actual !== actual || previous.normal !== normal || previous.unit !== unit ||
      (last && compare(event.start, sum([last.start, last.duration]))))) {
    discard();
  }
  const group: Group = lane.group ?? {
    events: [], ratio: { actual, normal, unit }, marked: starts,
    explicit: !!written || actual !== 3 || normal !== 2,
  };
  lane.group = group;
  group.events.push(event);
  if (stops && group.events.length !== actual) {
    discard();
    return;
  }
  if (group.events.length < actual) return;
  if (group.marked && !stops) {
    discard();
    return;
  }
  const key = id();
  for (const member of group.events) {
    member.tuplet = key;
    if (group.explicit) member.ratio = { ...group.ratio };
  }
  delete lane.group;
}

function convertBar(input: Node, index: number, state: State, context: Context, review: PartReview) {
  const { id, source, warn } = context;
  const bars: Measure[] = state.staves.map(() => ({ id: id(), meter: state.meter, voices: [] }));
  transpose(input, bars, index, context);
  const printed = input.attrs.number;
  if (printed !== undefined && printed !== String(state.nextNumber)) {
    if (/^(0|[1-9][0-9]{0,5})$/.test(printed)) {
      state.nextNumber = Number(printed);
      for (const bar of bars) bar.startNumber = state.nextNumber;
    } else warn("Numeração não representável. Foi mantida a sequência dos compassos.");
  }
  if (input.attrs.text && input.attrs.text !== printed) warn("Confira o texto exibido na numeração do compasso.");
  state.nextNumber++;
  const tracks: Lane[][] = bars.map(() => []);
  const proof = reviewMeasure(review, index, context);
  context.resolveHit = proof.resolveHit;
  const signs = directions(context, proof.direction);
  const endings = new Set<string>();
  let cursor: Fraction = [0, 1];
  let extent: Fraction = cursor;
  let previous: { event: MusicEvent; lane: Lane; voice: string; staff: number; printed: number } | undefined;
  function advance(length: Fraction) {
    cursor = sum([cursor, length]);
    if (compare(cursor, state.meter) > 0) invalid("Evento ultrapassa a barra de compasso.");
    if (compare(cursor, extent) > 0) extent = cursor;
  }
  function track(staff: number, voice: string): Lane {
    const order = state.staves[staff]!.voices;
    if (!order.has(voice)) {
      if (order.size >= xmlVoiceLimit) invalid("Mais de oito vozes por pauta.");
      order.set(voice, order.size);
      source.voices++;
    }
    return tracks[staff]![order.get(voice)!] ??= { events: [], grace: [], slash: false, languages: [] };
  }

  for (const node of input.children) {
    if (node.name === "attributes") {
      if (extent[0]) invalid("Mudança de atributos no meio do compasso.");
      attributes(node, bars, index, state, context);
      continue;
    }
    if (node.name === "backup") {
      const length = duration(node, state);
      if (compare(length, cursor) > 0) invalid("Recuo antes do início do compasso.");
      cursor = subtract(cursor, length);
      previous = undefined;
      continue;
    }
    if (node.name === "forward") {
      const voice = value(node, "voice");
      if (voice) track(staffIndex(value(node, "staff"), state), voice);
      advance(duration(node, state));
      previous = undefined;
      continue;
    }
    if (node.name === "barline") {
      const ending = barline(node, bars, warn);
      if (ending) endings.add(ending);
      const closing = child(node, "ending");
      if (closing?.attrs.number === "2" && closing.attrs.type !== "start" && !endings.has("volta2")) {
        warn("A segunda casa ocupa várias barras. Confira a extensão gráfica.");
      }
      continue;
    }
    const displayed = staffIndex(value(node, "staff"), state);
    if (node.name === "direction" || node.name === "harmony" || node.name === "sound") {
      proof.observe(displayed, () => signs.read(node, displayed, bars[displayed]!, cursor, state.divisions));
      continue;
    }
    if (node.name !== "note") {
      if (node.name !== "print") warn("Elemento sem equivalente — " + node.name + ".");
      continue;
    }

    if (node.children.filter(c => ["pitch", "rest", "unpitched"].includes(c.name)).length !== 1) {
      invalid("Nota sem tipo de altura único.");
    }
    // Ler apenas a primeira ocorrência deslocaria a nota de voz ou
    // escolheria uma razão de quiáltera sem saber qual era a pretendida.
    for (const key of ["voice", "staff", "time-modification", "grace", "chord"]) {
      if (all(node, key).length > 1) invalid("Indicação repetida na mesma nota — " + key + ".");
    }
    if (["attack", "release", "dynamics", "end-dynamics", "pizzicato", "time-only"].some(k => node.attrs[k] !== undefined)) {
      warn("Ajustes individuais de ataque, duração ou dinâmica não são portáveis.");
    }
    const explicit = value(node, "voice");
    const voice = explicit || "1";
    const rest = child(node, "rest");
    const grace = child(node, "grace");
    const chord = child(node, "chord");
    let staff = displayed;
    const marker = node.attrs.id;
    if (marker?.startsWith("SMcross-")) {
      const owner = marker.match(/^SMcross-P[1-9]\d*-S([12])-V([1-9]|1[0-6])-N[1-9]\d*$/);
      const original = Number(owner?.[1]) - 1;
      if (owner && !rest && bars.length === 2 && original !== displayed &&
          owner[2] === explicit && pianoVoiceOwner(Number(explicit)) === original) {
        staff = original;
      } else warn("Troca de pauta com referência incompatível. Confira a mão de origem.");
    } else if (explicit && previous?.voice === explicit && previous.event.kind === "note" &&
        !rest && !grace && !chord && bars.length === 2 && previous.staff !== displayed) {
      // Sem marcador, só seguir uma voz contínua. Um backup ou forward
      // interrompe a sequência e permite reutilizar o número na outra pauta.
      staff = previous.staff;
      warn("A mesma voz percorre duas pautas. Confira a mão de origem.");
    }
    if (chord && previous?.voice === voice) {
      if (previous.printed !== displayed) warn("Acorde dividido entre pautas. Alturas reunidas na pauta da nota principal.");
      staff = previous.staff;
    }
    proof.observe(staff, () => countNote(node, source));
    const lane = track(staff, voice);
    const ordinal = state.staves[staff]!.voices.get(voice)!;
    if (grace) {
      if (rest || child(node, "duration")) invalid("Ornamento com duração ou pausa.");
      if (["steal-time-previous", "steal-time-following", "make-time"].some(key => grace.attrs[key] !== undefined)) {
        warn("Ajustes de tempo da nota de ornamento não são portáveis.");
      }
      if (lane.grace.length && lane.slash !== (grace.attrs.slash === "yes")) {
        warn("Ornamentos com traços diferentes foram reunidos no mesmo grupo.");
      }
      const drum = child(node, "unpitched");
      if (chord || node.children.some(c => !["grace", "pitch", "type", "voice", "staff", "stem"].includes(c.name) &&
          !(drum && ["unpitched", "instrument", "notehead"].includes(c.name)))) {
        warn("Confira os sinais e acordes das notas de ornamento.");
      }
      if (lane.grace.length === 16) invalid("Mais de 16 notas de ornamento consecutivas.");
      proof.capture(node, staff, ordinal, cursor, [0, 1]);
      lane.grace.push(readPitch(node, context).midi);
      lane.slash ||= grace.attrs.slash === "yes";
      previous = undefined;
      continue;
    }

    const length = duration(node, state);
    if (chord) {
      if (rest || !previous || previous.lane !== lane || previous.event.kind !== "note" ||
          compare(length, previous.event.duration)) invalid("Acorde sem nota anterior de igual duração.");
      proof.capture(node, staff, ordinal, previous.event.start, length);
      chordTone(node, previous.event, context);
      continue;
    }
    proof.capture(node, staff, ordinal, cursor, length);
    const common = { id: id(), start: cursor, duration: length };
    const event: MusicEvent = rest ?
      { ...common, kind: "rest", hidden: node.attrs["print-object"] === "no" } :
      { ...common, kind: "note", ...readPitch(node, context) };
    if (event.kind === "note" && displayed !== staff) event.crossStaff = true;
    if (lane.grace.length) {
      if (event.kind === "note") {
        event.grace = lane.grace;
        mark(event, lane.slash ? "acciaccatura" : "appoggiatura");
      } else warn("Ornamento sem nota de apoio.");
      lane.grace = [];
      lane.slash = false;
    }
    if (node.attrs["print-object"] === "no" && !rest) warn("Nota oculta na origem volta a ficar visível.");
    for (const tag of node.children) {
      if (tag.name === "beam") {
        warn("Confira o agrupamento das barras de união no destino.");
        continue;
      }
      if (!["pitch", "rest", "unpitched", "duration", "tie", "instrument", "voice", "type", "dot",
          "accidental", "time-modification", "stem", "notehead", "staff", "notations", "lyric"].includes(tag.name)) {
        warn("Confira o sinal — " + tag.name + ".");
      }
    }
    tuplet(node, lane, event, context);
    annotations(node, event, context, lane.languages);
    lane.events.push(event);
    signs.anchor(staff, voice, event);
    previous = { event, lane, voice, staff, printed: displayed };
    advance(length);
  }

  if (!extent[0]) invalid("Compasso vazio ou sem duração.");
  const shorter = compare(extent, state.meter) < 0;
  const pickup = shorter && (input.attrs.implicit === "yes" || (index === 0 && input.attrs.number === "0"));
  // A curva não pode se alongar sobre uma pausa criada para completar a barra.
  signs.finish(pickup ? extent : state.meter);
  if (shorter && !pickup) warn("Compasso incompleto. O tempo restante recebeu pausas ocultas.");
  for (const [staff, bar] of bars.entries()) {
    if (pickup) bar.pickup = extent;
    if (state.groups) bar.groups = state.groups.slice();
    const target = state.staves[staff]!;
    for (let i = 0; i < Math.max(1, target.voices.size); i++) {
      const lane = tracks[staff]![i];
      if (lane?.grace.length) warn("Notas de ornamento sem nota de apoio.");
      if (lane?.group) warn("Quiáltera incompleta no fim do compasso. Durações preservadas.");
      const voice: Measure["voices"][number] = complete(lane?.events ?? [], bar.pickup ?? state.meter, id);
      if (lane?.languages.length) voice.lyricLanguages = lane.languages;
      bar.voices.push(voice);
    }
    if (!staff) for (const ending of endings) mark(bar.voices[0]!.events[0]!, ending);
    target.measures.push(bar);
  }
  proof.finish(bars, extent, tracks.reduce((n, lines) => n + lines.filter(Boolean).length, 0));
}

type Links = Pick<Context, "slurs" | "ties" | "stops" | "verses">;
function checkLinks(staff: Staff, { slurs, ties, stops, verses }: Links, warn: (index: number, message: string) => void,
    review: PartReview, staffNumber: number) {
  for (const [index, bar] of staff.measures.entries()) {
    for (const [v, voice] of bar.voices.entries()) {
      for (const [j, event] of voice.events.entries()) {
        const next = voice.events[j + 1] ?? staff.measures[index + 1]?.voices[v]?.events[0];
        const previous = voice.events[j - 1] ?? staff.measures[index - 1]?.voices[v]?.events.at(-1);
        if (event.kind === "note" && event.lyrics) verses.check(previous, event, next, message => warn(index, message));
        const endpoints = slurs.get(event.id);
        if (endpoints?.start) {
          if (event.kind === "note" && next?.kind === "note" && slurs.get(next.id)?.stop === endpoints.start) {
            mark(event, "slur");
          } else warn(index, "Ligadura de expressão sem destino imediato. Confira a frase.");
          reviewLink(review, index, staffNumber, "slurs", 1, event.marks?.includes("slur") ? 1 : 0, v);
        }
        if (endpoints?.stop) {
          const paired = previous && slurs.get(previous.id)?.start === endpoints.stop;
          if (!paired) warn(index, "Fim de ligadura sem início na nota anterior.");
          reviewLink(review, index, staffNumber, "slurStops", 1, paired ? 1 : 0, v);
        }
        const ends = stops.get(event.id);
        if (ends) {
          const paired = [...ends].filter(midi => previous && ties.get(previous.id)?.has(midi)).length;
          if (paired !== ends.size) warn(index, "Fim de ligadura de duração sem início na nota anterior.");
          reviewLink(review, index, staffNumber, "tieStops", ends.size, paired, v);
        }
        const tied = ties.get(event.id);
        if (!tied || event.kind !== "note") continue;
        const target = next?.kind === "note" ? [next.midi, ...(next.extra ?? [])] : [];
        const common = [event.midi, ...(event.extra ?? [])].filter(midi => target.includes(midi));
        // A marca nativa une todas as alturas em comum. Aplicá-la a um
        // subconjunto eliminaria ataques que existem no documento original.
        if (!common.length) warn(index, "Ligadura sem destino compatível na mesma voz.");
        else if (common.length !== tied.size || common.some(midi => !tied.has(midi))) {
          warn(index, "Ligadura parcial de acorde sem equivalente. Confira os ataques.");
        } else if (!next || common.some(midi => !stops.get(next.id)?.has(midi))) {
          warn(index, "Ligadura de duração sem fim na nota seguinte. O ataque foi mantido.");
        } else mark(event, "tie");
        reviewLink(review, index, staffNumber, "ties", tied.size, event.marks?.includes("tie") ? common.length : 0, v);
      }
    }
  }
}

function credits(root: Node, layouts: Project["layouts"], warn: Warn) {
  const information = child(root, "identification");
  if (information) for (const creator of all(information, "creator")) {
    const role = creator.attrs.type;
    const name = creator.text.trim();
    if (role !== "composer" && role !== "arranger") {
      warn("Há créditos sem campo equivalente no editor. Consulte o original.");
      continue;
    }
    if (!name) continue;
    const existing = layouts[role];
    const joined = existing ? existing + ", " + name : name;
    if (joined.length > 120) warn("Créditos acima de 120 caracteres. Consulte o original.");
    else layouts[role] = joined;
  }
  if (child(root, "defaults")?.children.some(tag => tag.name !== "lyric-language") || child(root, "credit")) {
    warn("Confira a diagramação e os textos de página do original.");
  }
}

function convert(root: Node, reference?: Partial<Counts>) {
  if (root.name !== "score-partwise" && root.name !== "score-timewise") invalid("Esperada partitura MusicXML partwise ou timewise.");
  const version = root.attrs.version ?? "1.0";
  if (version !== "4.0" && version !== "3.1") invalid("Versão MusicXML incompatível. Exporte em 4.0 ou 3.1.");
  const sourceParts = parts(root);
  const source = emptyCounts();
  const reviews: PartReview[] = [];
  source.measures = sourceParts[0]!.measures.length;
  const messages = warnings();
  if (child(required(root, "part-list"), "part-group")) {
    messages.add("Confira os grupos de partes, as chaves e os colchetes na grade.");
  }
  const work = child(root, "work");
  const title = (work && value(work, "work-title")) || value(root, "movement-title") || "Partitura importada";
  const project: Project = {
    score: { id: crypto.randomUUID(), revision: 0, title, parts: [] },
    instruments: [],
    layouts: { view: "written", breaks: [] },
  };
  credits(root, project.layouts, messages.add);
  const languages = lyricDefaults(root, messages.add);
  let serial = 0;
  // O tamanho no disco não limita o custo da grade. Uma pauta ausente em
  // muitos compassos gera vozes e pausas mesmo sem mais elementos XML.
  const id = () => {
    if (++serial > 64000) over("A grade expandida ultrapassa 64 mil objetos musicais.");
    return "xml-" + serial;
  };
  for (const [partIndex, { meta, measures }] of sourceParts.entries()) {
    const instrument = readInstrument(meta, id(), messages.add);
    const { profile } = instrument;
    const review = partReview(profile.name, measures.length);
    reviews.push(review);
    project.instruments.push(profile);
    const attrs = all(measures[0]!, "attributes");
    const stavesNode = attrs.find(a => child(a, "staves"));
    const count = integer((stavesNode && value(stavesNode, "staves")) ?? "1", 1, 4, "pautas");
    const staves: Staff[] = Array.from({ length: count }, () => ({ measures: [], voices: new Map() }));
    const state: State = { meter: [4, 4], nextNumber: 1, divisions: 1, staves };
    const links: Links = {
      slurs: new Map(), ties: new Map(), stops: new Map(), verses: planVerses(measures, languages),
    };
    if (count === 2) profile.grand = true;
    const part: Part = { id: id(), instrumentId: profile.id, measures: staves[0]!.measures };
    if (count > 1) part.staves = staves.slice(1).map(staff => ({ id: id(), measures: staff.measures }));
    project.score.parts.push(part);
    const location = (index: number) => profile.name + ", c. " + (index + 1) + " — ";
    const alert = (index: number, message: string) => {
      messages.add(location(index) + message);
      // Os avisos locais permitem navegar até uma barra mesmo depois de
      // esgotar a lista global. Limitar também o tamanho da amostra local.
      const notices = review.measures[index]!.notices ??= [];
      const sample = message.length > 320 ? message.slice(0, 319) + "…" : message;
      if (notices.length < 4 && !notices.includes(sample)) notices.push(sample);
      else if (notices.length === 4 && !notices.includes(sample)) notices.push("Há outros avisos neste compasso.");
    };
    if (!attrs.some(a => child(a, "divisions"))) alert(0, "Divisões ausentes. Adotada uma por semínima.");
    if (!attrs.some(a => child(a, "time"))) alert(0, "Fórmula ausente. Adotado 4/4.");
    if (!profile.percussion && all(meta, "midi-instrument").length > 1) alert(0, "Confira as mudanças de timbre.");
    let tabChecked = false;
    const systemBreaks: string[] = [];
    const pageBreaks: string[] = [];
    for (const [index, input] of measures.entries()) {
      const warn: Warn = message => alert(index, message);
      try {
        convertBar(input, index, state, { ...instrument, id, warn, source: review.source, ...links }, review);
        const local = review.measures[index]!.source;
        if (!profile.strings && all(input, "attributes").some(a =>
          all(a, "clef").some(clef => value(clef, "sign") === "TAB"))) {
          warn("Clave TAB sem afinação de cordas. Confira as alturas na clave de Sol.");
        }
        if (profile.strings && (local.notes || local.grace)) {
          if (!tabChecked) tabPlayback(profile, warn);
          tabChecked = true;
          if (local.tabs < local.notes) warn("TAB incompleta. Confira as notas sem posição de corda e casa.");
          if (local.grace) warn("Ornamentos na TAB sem digitação própria. Confira as alturas no destino.");
        }
      } catch (error) {
        const message = error instanceof XmlError ? error.message : "Tempo musical inválido.";
        throw new XmlError(error instanceof XmlError ? error.status : 422, location(index) + message);
      }
      const m = part.measures[index]!;
      const first = project.score.parts[0]!.measures[index]!;
      if (compare(m.pickup ?? m.meter, first.pickup ?? first.meter) !== 0) {
        invalid(location(index) + "Duração diferente nas partes.");
      }
      if (index === 0 && m.bpm && !project.layouts.bpm) {
        project.layouts.bpm = m.bpm;
        if (m.tempoUnit) project.layouts.tempoUnit = m.tempoUnit;
      }
      // A impressão não divide a obra em exercícios independentes.
      if (!partIndex && !index) project.layouts.breaks.push(m.id);
      const prints = all(input, "print");
      if (prints.some(node => node.attrs["new-system"] === "yes")) systemBreaks.push(m.id);
      if (prints.some(node => node.attrs["new-page"] === "yes")) pageBreaks.push(m.id);
      if (prints.some(node => node.children.length || Object.entries(node.attrs).some(([key, value]) =>
        key !== "id" && (value !== "yes" || (key !== "new-system" && key !== "new-page"))))) {
        warn("Confira os ajustes de diagramação além das quebras de sistema e de página.");
      }
    }
    if (systemBreaks.length || pageBreaks.length) {
      const settings = {
        ...(systemBreaks.length ? { systemBreaks } : {}),
        ...(pageBreaks.length ? { pageBreaks } : {}),
      };
      const overrides: Override[] = project.layouts.overrides ??= [];
      if (!partIndex) overrides.push(settings);
      if (sourceParts.length > 1) overrides.push({ partId: part.id, ...settings });
    }
    for (const [s, staff] of staves.entries()) checkLinks(staff, links, alert, review, s);
    review.result = countPart(part, profile.percussion, review.measures);
    for (const key of Object.keys(source) as (keyof Counts)[]) {
      if (key !== "measures") source[key] += review.source[key];
    }
  }
  const validated = parseProject(project);
  const report = diff(source, countProject(validated), reference);
  report.warnings.push(...messages.list());
  return { project: validated, version, report: { ...report, parts: reviews } };
}

export function readXml(bytes: Uint8Array, reference?: Partial<Counts>): ImportedXml {
  const { format, document, attachments } = inspectArchive(bytes);
  try {
    const result = convert(tree(document), reference);
    if (attachments) result.report.warnings.push(
      "O MXL inclui anexos que ficam no original. Total de arquivos adicionais — " + attachments + ".");
    return { format, ...result };
  } catch (error) {
    if (error instanceof XmlError) throw error;
    return invalid("Partitura incompatível com os limites do editor. O original foi preservado.");
  }
}
