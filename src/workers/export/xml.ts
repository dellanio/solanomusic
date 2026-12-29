import { strToU8, zipSync } from "fflate";
import { xmlVoice, xmlVoiceLimit } from "../xml-voices";
import { parseProject, type Project } from "../../core/archive";
import { staffs, type Measure, type MusicEvent } from "../../core/model";
import { transposeChord } from "../../core/harmony";
import { spellingId, xmlHarmony } from "../xml-harmony";
import { compare, type Fraction } from "../../core/time";
import { endingSpans, type EndingSpan } from "../../core/play/route";
import { quarter, quarterRate, tempoUnits } from "../../core/play/tempo";
import { navigation } from "../import/xml-form";
import { keyFor } from "../../layout/part";
import { maxXmlBytes, type XmlFormat } from "../import/limits";
import { invalid, over, XmlError } from "../import/xml-nodes";
import {
  accidentalNames, alteration, articulations, clefs, dynamics, gradualPlayback, heads, major, minor,
  naturalMidi, normalTypes, ornaments, tabPlayback, warnings, type Note, type Warn,
} from "../import/xml-values";

export type ExportedXml = { bytes: Uint8Array; warnings: string[] };
type Instrument = Project["instruments"][number];
type Device = { id: string; name: string; key?: number };
type OutputPart = {
  profile: Instrument;
  partId: string;
  devices: Map<string, Device>;
  crossing: number;
  chords: number;
};
type VoiceContext = {
  part: OutputPart;
  slurLevels: Map<number, number>;
  location: string;
  divisions: number;
  voice: number;
  staff: number;
  warn: Warn;
  flats: boolean;
  openWords: boolean[];
  ending: EndingSpan | undefined;
  languages: readonly (string | null)[];
};

const declaration = '<?xml version="1.0" encoding="UTF-8"?>\n';
const wrap = (tag: string, body: string | number) => "<" + tag + ">" + body + "</" + tag + ">";

function escaped(text: string) {
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff\ud800-\udfff]/u.test(text)) invalid("O texto contém caracteres inválidos para XML.");
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\r", "&#13;");
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

function resolution(bars: Measure[]) {
  let divisions = 1;
  for (const bar of bars) for (const voice of bar.voices) for (const e of voice.events) {
    const denominator = e.duration[1];
    const unit = denominator / gcd(4, denominator);
    divisions = divisions / gcd(divisions, unit) * unit;
    if (!Number.isSafeInteger(divisions) || divisions > 1000000) invalid("Resolução rítmica incompatível com MusicXML.");
  }
  return divisions;
}

function ticks([n, d]: Fraction, divisions: number) {
  const units = BigInt(n) * 4n * BigInt(divisions);
  if (units % BigInt(d) || units / BigInt(d) > 100000000n) invalid("Duração incompatível com MusicXML.");
  return wrap("duration", String(units / BigInt(d)));
}

function spelling(midi: number, flats: boolean, prefix = "", specific?: number) {
  const possibilities = specific === undefined ? (flats ? [0, -1, 1] : [0, 1, -1]) : [specific];
  for (const alter of possibilities) {
    const base = midi - alter;
    const step = naturalMidi.indexOf(base % 12);
    const octave = Math.floor(base / 12) - 1;
    if (step === -1 || octave < 0 || octave > 9) continue;
    return wrap(prefix + "step", "CDEFGAB"[step]!) +
      (alter ? wrap(prefix + "alter", alter) : "") + wrap(prefix + "octave", octave);
  }
  return "";
}

function pitched(midi: number, context: VoiceContext, accidental?: Note["accidental"]) {
  const written = midi + context.part.profile.writtenOffset;
  const contents = spelling(written, context.flats, "", accidental && alteration[accidental]);
  if (contents) {
    return { xml: wrap("pitch", contents), sign: accidental ? wrap("accidental", accidentalNames[accidental]) : "" };
  }
  const fallback = spelling(written, context.flats);
  if (!fallback) invalid(context.location + " — MIDI " + midi +
    ". Altura escrita fora das oitavas 0 a 9 do MusicXML. Use .solano para preservar a partitura.");
  context.warn("Acidente incompatível com a altura. Som preservado.");
  return { xml: wrap("pitch", fallback), sign: "" };
}

function unpitched(midi: number, note: Note | undefined, context: VoiceContext) {
  const { profile, partId, devices } = context.part;
  // A apojatura conserva só a chave MIDI. Recuperar a grafia do kit quando única.
  const candidates = profile.kit?.filter(item => item.midi === midi) ?? [];
  if (!note && candidates.length > 1) context.warn("Confira a cabeça de percussão do ornamento no mapa.");
  const hit = note ? candidates.find(item => note.hit && midi === note.midi ? item.id === note.hit :
    item.head === (note.head ?? "normal")) : candidates[0];
  const deviceKey = hit ? "id-" + hit.id : "midi-" + midi;
  if (!devices.has(deviceKey)) {
    devices.set(deviceKey, { id: partId + "-I" + (devices.size + 1), key: midi, name: hit?.name ?? "Golpe " + midi });
  }
  const position = 2 * (hit?.line ?? Math.ceil((profile.lines ?? 5) / 2));
  if (!hit) context.warn("Golpe sem linha no mapa. Confira a posição na pauta.");
  if (position >= 42) context.warn("Linha de percussão acima do limite de exibição. Som preservado.");
  const display = position >= 42 ? "<unpitched/>" : wrap("unpitched",
    wrap("display-step", "CDEFGAB"[position % 7]!) + wrap("display-octave", 4 + Math.floor(position / 7)));
  const head = hit && hit.head !== "normal" ? wrap("notehead", heads[hit.head]) : "";
  return { xml: display, device: '<instrument id="' + devices.get(deviceKey)!.id + '"/>', head };
}

function describe({ profile, partId, devices }: OutputPart) {
  if (!devices.size && !profile.percussion) devices.set("main", { id: partId + "-I1", name: profile.name });
  const list = [...devices.values()];
  const instruments = list.map(d => '<score-instrument id="' + d.id + '">' +
    wrap("instrument-name", escaped(d.name)) + "</score-instrument>").join("");
  const midi = list.map(d => {
    const body = (d.key !== undefined ? wrap("midi-channel", 10) : "") +
      (profile.program !== undefined ? wrap("midi-program", profile.program + 1) : "") +
      (d.key !== undefined ? wrap("midi-unpitched", d.key + 1) : "");
    return body ? '<midi-instrument id="' + d.id + '">' + body + "</midi-instrument>" : "";
  }).join("");
  return '<score-part id="' + partId + '">' + wrap("part-name", escaped(profile.name)) +
    (profile.abbr ? wrap("part-abbreviation", escaped(profile.abbr)) : "") + instruments + midi + "</score-part>";
}

function settings(profile: Instrument, warn: Warn) {
  // A primeira corda fica no topo, mas MusicXML numera as linhas de baixo
  // para cima. Manter a pauta tradicional e declarar linhas extras ocultas.
  const visible = profile.lines ?? 5;
  const total = Math.max(visible, profile.strings?.length ?? 0);
  let lines = profile.lines !== undefined || profile.strings ? wrap("staff-lines", total) : "";
  for (let n = visible + 1; n <= total; n++) lines += '<line-detail line="' + n + '" print-object="no"/>';
  const strings = profile.strings?.map((midi, index) => {
    const open = spelling(midi, false, "tuning-");
    if (!open) invalid("Afinação fora da extensão escrita em MusicXML.");
    return '<staff-tuning line="' + (total - index) + '">' + open + "</staff-tuning>";
  }).join("") ?? "";
  const details = lines + strings + (profile.capo ? wrap("capo", profile.capo) : "");
  let result = details ? wrap("staff-details", details) : "";
  const offset = -profile.writtenOffset;
  if (offset || profile.writtenDiatonic !== undefined) {
    const octave = Math.trunc(offset / 12);
    const dia = profile.writtenDiatonic !== undefined
      ? wrap("diatonic", -profile.writtenDiatonic - 7 * octave) : "";
    result += wrap("transpose", dia + wrap("chromatic", offset % 12) + (octave ? wrap("octave-change", octave) : ""));
  }
  if (profile.kit?.some(hit => (hit.input !== undefined && hit.input !== hit.midi) || hit.voice || hit.stem)) {
    warn("O mapa de entrada do kit, as vozes e as hastes padrão ficam no projeto. Os golpes escritos foram mantidos.");
  }
  if (profile.sound === "none") warn("O editor de destino pode atribuir um timbre à pauta sem som.");
  if (profile.strings) tabPlayback(profile, warn);
  if (profile.frets && profile.frets !== 24) warn("Confira o limite de casas da TAB no editor de destino.");
  if (profile.pairs?.some(pair => pair !== null)) warn("Confira as ordens duplas do instrumento no destino.");
  return result;
}

function attributes(bars: Measure[], first: boolean, divisions: number, profile: Instrument, warn: Warn) {
  const number = (i: number) => bars.length > 1 ? ' number="' + (i + 1) + '"' : "";
  const keys = bars.map((bar, i) => {
    const offset = profile.percussion ? 0 : profile.writtenOffset;
    if (!bar.key && (!first || offset % 12 === 0)) return "";
    const written = keyFor(bar.key ?? "C", offset);
    const mode = written.endsWith("m") ? "minor" : "major";
    const pos = (mode === "minor" ? minor : major).indexOf(written);
    if (pos === -1) {
      warn("Armadura escrita sem equivalente — " + written + ".");
      return "";
    }
    return "<key" + number(i) + ">" + wrap("fifths", pos - 7) + wrap("mode", mode) + "</key>";
  }).join("");
  const [beats, unit] = bars[0]!.meter;
  if (bars.some(b => b.meter[0] !== beats || b.meter[1] !== unit)) invalid("Fórmulas diferentes nas pautas da parte.");
  const groups = bars.find(bar => bar.groups)?.groups;
  const time = wrap("time", wrap("beats", groups?.join("+") ?? beats) + wrap("beat-type", unit));
  const signs = bars.map((bar, i) => {
    const code = bar.clef ?? (first ? (i ? "bass" : profile.clef ?? (profile.percussion ? "percussion" : "treble")) : undefined);
    if (!code) return "";
    const [sign, line] = clefs[code];
    return "<clef" + number(i) + ">" + wrap("sign", sign) + (line ? wrap("line", line) : "") + "</clef>";
  }).join("");
  return wrap("attributes", wrap("divisions", divisions) + keys + time +
    (first && bars.length > 1 ? wrap("staves", bars.length) : "") + signs + (first ? settings(profile, warn) : ""));
}

function direction(type: string, voice: number, staff: number, sound = "") {
  return wrap("direction", wrap("direction-type", type) + wrap("voice", voice) + wrap("staff", staff) + sound);
}

function frame(diagram: Note["diagram"], { part, warn }: VoiceContext) {
  if (!diagram) return "";
  const { strings, capo, firstFret, frets, fingers, barre } = diagram;
  if (part.profile.strings?.join(",") !== strings.join(",") || (part.profile.capo ?? 0) !== capo) {
    warn("Diagrama de cifra omitido. A afinação ou o capotraste difere da pauta.");
    return "";
  }
  const visible = Math.max(4, ...frets.map(fret => (fret ?? 0) - firstFret + 1));
  const canDraw = barre && frets[barre.from - 1] === barre.fret && frets[barre.to - 1] === barre.fret &&
    (fingers[barre.from - 1] === barre.finger || fingers[barre.to - 1] === barre.finger);
  if (barre && !canDraw) warn("Pestana do diagrama sem indicação completa nas extremidades. Casas preservadas.");
  const notes = frets.map((fret, i) => {
    if (fret === null) return "";
    const position = wrap("string", i + 1) + wrap("fret", fret);
    const finger = fingers[i] ? wrap("fingering", fingers[i]!) : "";
    const edge = canDraw && i + 1 === barre.to ? type("barre", "start") :
      canDraw && i + 1 === barre.from ? type("barre", "stop") : "";
    return wrap("frame-note", position + finger + edge);
  }).join("");
  return wrap("frame", wrap("frame-strings", strings.length) + wrap("frame-frets", visible) +
    wrap("first-fret", firstFret) + notes);
}

function harmony(text: string, context: VoiceContext, diagram?: Note["diagram"]) {
  const { part, voice, staff, warn } = context;
  const offset = part.profile.writtenOffset;
  const written = transposeChord(text, offset);
  const shape = xmlHarmony(written);
  if (!shape) {
    warn("Cifra sem equivalente, enviada como texto — " + text + ".");
    if (diagram) warn("Diagrama omitido porque a cifra foi enviada como texto.");
    return direction(wrap("words", escaped(written)), voice, staff);
  }
  const label = (tag: string, value: string, display: string | undefined) => display === undefined ?
    wrap(tag, value) : "<" + tag + ' text="' + escaped(display) + '">' + value + "</" + tag + ">";
  const name = (prefix: string, { step, alter, text }: typeof shape.root) => wrap(prefix,
    label(prefix + "-step", step, text) + (alter ? wrap(prefix + "-alter", alter) : ""));
  const body = name("root", shape.root) + label("kind", shape.kind, shape.text) +
    (shape.bass ? name("bass", shape.bass) : "") + frame(diagram, context) + wrap("staff", staff);
  if (transposeChord(shape.canonical, -offset) === text) return wrap("harmony", body);
  if (!part.chords) warn("A grafia original da cifra pode mudar se outro editor substituir os identificadores.");
  const id = "SMchord-" + part.partId + "-N" + ++part.chords + "-" + spellingId(text);
  return '<harmony id="' + id + '">' + body + "</harmony>";
}

function verseRows(e: MusicEvent | undefined) {
  return e?.kind === "note" ? e.lyrics ?? (e.lyric ? [e.lyric] : []) : [];
}

function verses(note: Note, previous: MusicEvent | undefined, next: MusicEvent | undefined, context: VoiceContext) {
  const after = verseRows(next);
  return verseRows(note).map((text, i) => {
    if (!text) return "";
    const extendsWord = after[i] === "_";
    let body: string;
    if (text === "_") {
      if (!verseRows(previous)[i]) context.warn("Extensão de letra sem sílaba anterior. Confira a estrofe " + (i + 1) + ".");
      body = type("extend", extendsWord ? "continue" : "stop");
    } else {
      // O hífen pode atravessar pausas e notas sem texto. Acompanhar cada estrofe da voz.
      const hyphen = text.endsWith("-");
      const syllabic = context.openWords[i] ? (hyphen ? "middle" : "end") : (hyphen ? "begin" : "single");
      context.openWords[i] = hyphen;
      const language = context.languages[i];
      const start = language ? '<text xml:lang="' + language + '">' : "<text>";
      const value = hyphen ? text.slice(0, -1) : text;
      const fragments = value.split("‿");
      if (fragments.some(fragment => !fragment)) context.warn("Elisão incompleta. Confira a estrofe " + (i + 1) + ".");
      body = wrap("syllabic", syllabic) + fragments.map(fragment => start + escaped(fragment) + "</text>")
        .join("<elision>‿</elision>");
      if (extendsWord) body += type("extend", "start");
    }
    return '<lyric number="' + (i + 1) + '">' + body + "</lyric>";
  }).join("");
}

const figures = ["breve", ...normalTypes, "256th", "512th", "1024th"];
function figure(event: MusicEvent, warn: Warn) {
  const [n, d] = event.duration;
  const length = event.ratio ? (n * event.ratio.actual) / (d * event.ratio.normal) : n / d * (event.tuplet ? 1.5 : 1);
  for (let dots = 0; dots <= 3; dots++) {
    const index = Math.log2((2 - 2 ** -dots) / length) + 1;
    if (Number.isInteger(index) && figures[index]) return wrap("type", figures[index]!) + "<dot/>".repeat(dots);
  }
  if (event.kind === "note") warn("Figura sem tipo gráfico exato. Duração preservada.");
  return "";
}

const articulationMap = new Map(Object.entries(articulations));
const ornamentMap = new Map(Object.entries(ornaments));
const empty = (name: string) => "<" + name + "/>";
const type = (tag: string, value: string) => "<" + tag + ' type="' + value + '"/>';
const has = (e: MusicEvent | undefined, sign: string) => e?.marks?.includes(sign);
const contains = (e: MusicEvent | undefined, midi: number) => e?.kind === "note" && (e.midi === midi || e.extra?.includes(midi));

function signs(event: MusicEvent, previous: MusicEvent | undefined, next: MusicEvent | undefined, context: VoiceContext) {
  const { voice, staff, warn } = context;
  let before = event.text ? direction(wrap("words", escaped(event.text)), voice, staff) : "";
  if (event.kind === "note") {
    if (event.chordReview) warn("Revisão pendente da cifra. Confira a transposição antes de usar a cópia.");
    if (event.chord) before += harmony(event.chord, context, event.diagram);
    else if (event.diagram) warn("Diagrama omitido por falta de cifra.");
  }
  let notation = "";
  let arts = "";
  let embellishments = "";
  function slur(edge: "start" | "stop") {
    // MusicXML 4.0 limita number-level a 16, mesmo em partes de quatro pautas.
    const levels = context.slurLevels;
    let number = levels.get(voice);
    if (edge === "stop") {
      if (number === undefined) invalid("Ligadura de expressão sem início na voz.");
      levels.delete(voice);
    } else {
      const used = new Set(levels.values());
      number = 1;
      while (used.has(number)) number++;
      if (number > 16) invalid("Mais de 16 ligaduras de expressão simultâneas na parte.");
      levels.set(voice, number);
    }
    return '<slur type="' + edge + '" number="' + number + '"/>';
  }
  if (has(previous, "slur") && previous?.kind === "note" && event.kind === "note") notation += slur("stop");
  for (const sign of event.marks ?? []) {
    if (dynamics.has(sign)) before += direction(wrap("dynamics", empty(sign)), voice, staff);
    else if (articulationMap.has(sign)) arts += empty(articulationMap.get(sign)!);
    else if (ornamentMap.has(sign)) embellishments += empty(ornamentMap.get(sign)!);
    else if (sign === "volta1" || sign === "volta2") {
      if (sign !== "volta" + context.ending?.number) warn("Confira as casas de repetição, sem extensão inequívoca.");
    } else if (navigation.has(sign)) {
      const command = navigation.get(sign)!;
      const label = command.label ? wrap("words", command.label) : empty(sign);
      before += direction(label, voice, staff, "<sound " + command.attr + '="' + command.token + '"/>');
    }
    else if (sign === "fermata") notation += empty(sign);
    else if (sign === "arpeggio") notation += "<arpeggiate/>";
    else if (sign === "slur" && event.kind === "note" && next?.kind === "note") notation += slur("start");
    else if (sign === "tie" && event.kind === "note" &&
        [event.midi, ...(event.extra ?? [])].some(midi => contains(next, midi))) continue;
    else if ((sign === "acciaccatura" || sign === "appoggiatura") && event.kind === "note" && event.grace?.length) continue;
    else warn("Sinal sem equivalente ou sem destino — " + sign + ".");
  }
  if (arts) notation += wrap("articulations", arts);
  if (embellishments) notation += wrap("ornaments", embellishments);
  if (event.tuplet && event.tuplet !== previous?.tuplet) notation += type("tuplet", "start");
  if (event.tuplet && event.tuplet !== next?.tuplet) notation += type("tuplet", "stop");
  return { before, notation };
}

function technical(tab: Note["tab"] | null) {
  return tab ? wrap("technical", wrap("string", tab.string) + wrap("fret", tab.fret)) : "";
}

function writeEvent(e: MusicEvent, previous: MusicEvent | undefined, next: MusicEvent | undefined, context: VoiceContext) {
  const { part, voice, staff, warn, divisions } = context;
  const { before, notation } = signs(e, previous, next, context);
  const duration = ticks(e.duration, divisions);
  const appearance = wrap("voice", voice) + figure(e, warn);
  const crossing = e.kind === "note" && e.crossStaff;
  const where = wrap("staff", crossing ? 3 - staff : staff);
  // staff indica a pauta impressa. A voz, a harmonia e as direções
  // continuam vinculadas à pauta lógica. O id evita inferir a mão de
  // origem quando o trecho inteiro usa a outra pauta.
  function note(body: string) {
    if (!crossing) return wrap("note", body);
    if (!part.crossing) warn("Confira a troca de pauta se outro editor mudar os identificadores das notas ou os números de voz.");
    const id = "SMcross-" + part.partId + "-S" + staff + "-V" + voice + "-N" + ++part.crossing;
    return '<note id="' + id + '">' + body + "</note>";
  }
  if (e.beam) warn("Agrupamento manual das barras de união não é portátil. Confira a pulsação no destino.");
  const ratio = e.tuplet ? wrap("time-modification", wrap("actual-notes", e.ratio?.actual ?? 3) +
    wrap("normal-notes", e.ratio?.normal ?? 2) +
    (e.ratio ? wrap("normal-type", normalTypes[Math.log2(e.ratio.unit)]!) : "")) : "";
  if (e.kind === "rest") {
    return before + (e.hidden ? '<note print-object="no">' : "<note>") +
      "<rest/>" + duration + appearance + ratio + where + (notation ? wrap("notations", notation) : "") + "</note>";
  }
  let output = before;
  if (e.gate !== undefined) {
    warn("Duração de execução de " + e.gate + "% sem equivalente portátil. A figura escrita foi mantida.");
  }
  if (part.profile.strings && e.grace?.length) {
    warn("Ornamentos na TAB sem digitação própria. Confira as alturas no destino.");
  }
  for (const midi of e.grace ?? []) {
    const slash = has(e, "acciaccatura") ? "yes" : "no";
    const grace = part.profile.percussion ? unpitched(midi, undefined, context) : pitched(midi, context);
    output += note('<grace slash="' + slash + '"/>' + grace.xml +
      ("device" in grace ? grace.device : "") + wrap("voice", voice) + "<type>eighth</type>" +
      ("head" in grace ? grace.head : "") + where);
  }
  for (const [index, midi] of [e.midi, ...(e.extra ?? [])].entries()) {
    const sound = part.profile.percussion ? unpitched(midi, e, context) : pitched(midi, context, index ? undefined : e.accidental);
    const stop = has(previous, "tie") && contains(previous, midi);
    const start = has(e, "tie") && contains(next, midi);
    const ties = (tag: string) => (stop ? type(tag, "stop") : "") + (start ? type(tag, "start") : "");
    const stem = e.stem ? wrap("stem", e.stem) : "";
    const head = e.head ? wrap("notehead", heads[e.head]) : "";
    const tab = index ? e.extraTabs?.[index - 1] : e.tab;
    if (part.profile.strings && !tab) {
      warn("TAB incompleta. Alguns leitores podem omitir notas sem indicação de corda e casa.");
    }
    const extras = ties("tied") + (index ? "" : notation) + technical(tab);
    output += note((index ? "<chord/>" : "") + sound.xml + duration + ties("tie") +
      ("device" in sound ? sound.device : "") + appearance + ("sign" in sound ? sound.sign : "") +
      ratio + stem + head + where + (extras ? wrap("notations", extras) : "") + (index ? "" : verses(e, previous, next, context)));
  }
  return output;
}

function ending(style: Measure["bar"], span: EndingSpan | undefined) {
  const repeat = style === "repeatEnd" || style === "repeatBoth" ? '<repeat direction="backward"/>' : "";
  const line = style === "double" || style === "end" ?
    wrap("bar-style", style === "end" ? "light-heavy" : "light-light") : "";
  const close = span && (span.edge === "single" || span.edge === "end") ?
    '<ending number="' + span.number + '" type="' + (span.number === 1 ? "stop" : "discontinue") + '"/>' : "";
  return line || close || repeat ? '<barline location="right">' + line + close + repeat + "</barline>" : "";
}

function metronome(bpm: number, unit: Fraction) {
  const mark = tempoUnits.find(item => item.value.join("/") === unit.join("/"));
  if (!mark) invalid("Unidade de andamento sem equivalente.");
  return direction(wrap("metronome", wrap("beat-unit", mark.xml) + (unit[0] === 3 ? "<beat-unit-dot/>" : "") +
    wrap("per-minute", bpm)), 1, 1, '<sound tempo="' + quarterRate(bpm, unit) + '"/>');
}

type TempoPoint = { speed: number; unit: Fraction; restore: boolean };

/** O andamento pertence à coluna da grade. Um instrumento pode receber
 * o destino de uma curva cuja unidade foi escrita em outra parte. */
function tempoPlan(project: Project, alert: Warn): TempoPoint[] {
  const rows = staffs(project.score);
  const starts = new Set(project.layouts.breaks);
  let speed = project.layouts.bpm ?? 96;
  let unit: Fraction = project.layouts.tempoUnit ?? quarter;
  return rows[0]!.measures.map((primary, i) => {
    const bars = rows.map(row => row.measures[i]!);
    const mark = bars.find(bar => bar.bpm !== undefined);
    const final = bars.find(bar => bar.tempoTo !== undefined)?.tempoTo;
    const reset = !i || starts.has(primary.id);
    if (reset) {
      speed = project.layouts.bpm ?? 96;
      unit = project.layouts.tempoUnit ?? quarter;
    }
    if (mark?.bpm) {
      speed = mark.bpm;
      unit = mark.tempoUnit ?? quarter;
    }
    if (bars.some(bar => (bar.bpm && (bar.bpm !== speed || compare(bar.tempoUnit ?? quarter, unit))) ||
        (bar.tempoTo && bar.tempoTo !== final))) {
      alert("c. " + (i + 1) + " — Andamentos conflitantes na grade. Confira o valor inicial e o final da curva.");
    }
    const restore = reset && !mark && (i > 0 || project.layouts.bpm !== undefined);
    const point = { speed, unit, restore };
    if (final) speed = final;
    return point;
  });
}

function writePart(project: Project, partIndex: number, output: OutputPart, alert: Warn,
    spans: Map<number, EndingSpan>, plan: TempoPoint[]) {
  const part = project.score.parts[partIndex]!;
  const staves = [part, ...(part.staves ?? [])];
  // O MusicXML recomenda que as marcas de impressão da grade ocorram
  // na mesma posição em todas as partes. A parte avulsa tem vista própria.
  const layout = project.layouts.overrides?.find(item => !item.partId) ??
    (project.score.parts.length === 1 ? project.layouts.overrides?.find(item => item.partId === part.id) : undefined);
  const systems = new Set(layout?.systemBreaks);
  const pages = new Set(layout?.pageBreaks);
  const breaks = new Set(project.layouts.breaks);
  const keys = staves.map(() => keyFor("C", output.profile.percussion ? 0 : output.profile.writtenOffset));
  let printed = 0;
  const words = new Map<number, boolean[]>();
  const named = new Set<number>();
  const slurLevels = new Map<number, number>();
  let xml = "";
  const { profile } = output;
  for (const [i, primary] of part.measures.entries()) {
    const bars = staves.map(s => s.measures[i]!);
    printed = primary.startNumber ?? printed + 1;
    const warn: Warn = message => alert(profile.name + ", c. " + (i + 1) + " — " + message);
    const divisions = resolution(bars);
    const main = project.score.parts[0]!.measures[i]!.id;
    const system = systems.has(main) || (i > 0 && breaks.has(main));
    const page = pages.has(main);
    let body = system || page ? "<print" + (system ? ' new-system="yes"' : "") +
      (page ? ' new-page="yes"' : "") + "/>" : "";
    const span = spans.get(i);
    const forward = primary.bar === "repeatStart" || part.measures[i - 1]?.bar === "repeatBoth";
    const start = span && (span.edge === "start" || span.edge === "single") ?
      '<ending number="' + span.number + '" type="start"/>' : "";
    if (start || forward) body += '<barline location="left">' + start +
      (forward ? '<repeat direction="forward"/>' : "") + "</barline>";
    body += attributes(bars, !i, divisions, profile, warn);
    const local = bars.find(bar => bar.bpm !== undefined);
    const target = bars.find(bar => bar.tempoTo !== undefined)?.tempoTo;
    const { speed, unit, restore } = plan[i]!;
    const bpm = local?.bpm ?? (!partIndex && restore ? speed : undefined);
    if (bpm || target) body += metronome(speed, unit);
    let finalTempo = "";
    if (target) {
      // A indicação e o metrônomo final continuam legíveis em outros
      // editores. O par de IDs permite reconstituir a curva na reabertura.
      const key = "SMgradual-" + output.partId + "-" + (i + 1);
      const label = target > speed ? "accel." : target < speed ? "rit." : "a tempo";
      body += direction(wrap("words", label), 1, 1).replace("<direction>", '<direction id="' + key + '-start">');
      finalTempo = metronome(target, unit).replace("<direction>", '<direction id="' + key + '-end">');
      warn(gradualPlayback);
    }
    for (const [s, bar] of bars.entries()) {
      if (bar.voices.length > xmlVoiceLimit) invalid("Mais de oito vozes por pauta.");
      if (bar.key) keys[s] = keyFor(bar.key, profile.percussion ? 0 : profile.writtenOffset);
      if (s && bar.startNumber !== undefined && bar.startNumber !== printed) {
        warn("A referência de numeração da pauta principal prevalece nesta parte.");
      }
      const signature = keys[s]!;
      const flats = (signature.endsWith("m") ? minor : major).indexOf(signature) < 7;
      if (s && ((bar.bpm && bar.bpm !== bpm) || (bar.bar && bar.bar !== primary.bar))) {
        warn("Andamento ou barra da pauta adicional difere da principal.");
      }
      for (const [v, voice] of bar.voices.entries()) {
        const number = xmlVoice(s, v, staves.length);
        if (voice.name && !named.has(number)) {
          named.add(number);
          warn("O nome da voz " + (v + 1) + " da pauta " + (s + 1) + " fica no projeto. A cópia usa o número da voz.");
        }
        if (v || s) body += wrap("backup", ticks(primary.pickup ?? primary.meter, divisions));
        if (!v && bar.rehearsal) body += direction(wrap("rehearsal", escaped(bar.rehearsal)), number, s + 1);
        const openWords = words.get(number) ?? [];
        words.set(number, openWords);
        const context: VoiceContext = {
          location: profile.name + ", c. " + (i + 1) + ", pauta " + (s + 1) + ", voz " + (v + 1),
          part: output, slurLevels, divisions, staff: s + 1, voice: number, flats, warn, openWords, ending: span,
          languages: voice.lyricLanguages ?? [],
        };
        const measures = staves[s]!.measures;
        for (const [j, e] of voice.events.entries()) {
          const previous = voice.events[j - 1] ?? measures[i - 1]?.voices[v]?.events.at(-1);
          const next = voice.events[j + 1] ?? measures[i + 1]?.voices[v]?.events[0];
          body += writeEvent(e, previous, next, context);
          if (body.length > maxXmlBytes) over();
        }
      }
    }
    xml += '<measure number="' + printed + '"' + (primary.pickup ? ' implicit="yes"' : "") + ">" +
      body + finalTempo + ending(primary.bar, span) + "</measure>";
    if (xml.length > maxXmlBytes) over();
  }
  return '<part id="' + output.partId + '">' + xml + "</part>";
}

function packageMxl(bytes: Uint8Array) {
  const manifest = declaration + '<container><rootfiles><rootfile full-path="score.musicxml" ' +
    'media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>';
  const mime = strToU8("application/vnd.recordare.musicxml");
  const container = strToU8(manifest);
  if (bytes.length + mime.length + container.length > maxXmlBytes) over();
  const data = zipSync({
    mimetype: [mime, { level: 0 }],
    "META-INF/container.xml": container,
    "score.musicxml": bytes,
  }, { mtime: new Date(2000, 0, 1) });
  if (data.length > maxXmlBytes) over();
  return data;
}

export function writeXml(input: Project, target: XmlFormat = "musicxml"): ExportedXml {
  const project = parseProject(input);
  const messages = warnings();
  const spans = endingSpans(project.score, project.layouts.breaks);
  const plan = tempoPlan(project, messages.add);
  const profiles = new Map(project.instruments.map(p => [p.id, p]));
  let body = "";
  let headers = "";
  for (const [index, part] of project.score.parts.entries()) {
    const output: OutputPart = {
      partId: "P" + (index + 1), profile: profiles.get(part.instrumentId)!, devices: new Map(), crossing: 0, chords: 0,
    };
    body += writePart(project, index, output, messages.add, spans, plan);
    headers += describe(output);
    if (body.length + headers.length > maxXmlBytes) over();
  }
  const title = wrap("work", wrap("work-title", escaped(project.score.title)));
  const creators = (["composer", "arranger"] as const).map(role => {
    const name = project.layouts[role];
    return name ? '<creator type="' + role + '">' + escaped(name) + "</creator>" : "";
  }).join("");
  const information = creators ? wrap("identification", creators) : "";
  if (project.layouts.overrides?.some(item =>
    (project.score.parts.length > 1 && item.partId) ||
    Object.keys(item).some(key => !["partId", "systemBreaks", "pageBreaks"].includes(key)))) {
    messages.add("Confira a diagramação no destino. A grade usa suas próprias quebras e omite outros ajustes locais.");
  }
  const start = project.score.parts[0]!.measures[0]!.id;
  if (project.layouts.breaks.some(id => id !== start)) {
    messages.add("Exporte um arquivo por exercício. Uma partitura única mantém as quebras de sistema e perde as pausas da sequência.");
  }
  const xml = declaration + '<score-partwise version="4.0">' + title + information +
    wrap("part-list", headers) + body + "</score-partwise>";
  const bytes = strToU8(xml);
  if (bytes.length > maxXmlBytes) over();
  return { bytes: target === "mxl" ? packageMxl(bytes) : bytes, warnings: messages.list() };
}

export function writeXmlBlocks(projects: Project[], target: XmlFormat = "musicxml"): Array<ExportedXml & { name: string }> {
  const width = Math.max(2, String(projects.length).length);
  return projects.map((project, i) => {
    // Cada arquivo reinicia a contagem de compassos. Identifique a origem
    // antes de reunir avisos iguais na entrega da folha.
    const label = "Exercício " + (i + 1) + " · ";
    try {
      const { bytes, warnings } = writeXml(project, target);
      return {
        name: String(i + 1).padStart(width, "0") + "." + target,
        bytes, warnings: warnings.map(message => label + message),
      };
    } catch (error) {
      if (error instanceof XmlError) throw new XmlError(error.status, label + error.message);
      throw error;
    }
  });
}
