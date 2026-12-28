import type { Project } from "../../core/archive";
import type { MusicEvent } from "../../core/model";
import { setExtraTab } from "../../core/instruments/tab";
import type { Counts } from "./diff";
import { all, child, integer, invalid, required, value, type Node } from "./xml-nodes";
import {
  accidentalNames, articulations, dynamics, heads, lookup, ornaments, pitch, sound, type Note, type Warn,
} from "./xml-values";

type Instrument = Project["instruments"][number];
type Hit = NonNullable<Instrument["kit"]>[number];
export type Context = {
  profile: Instrument;
  sounds: Map<string, { midi: number; name: string }>;
  source: Counts;
  slurs: Map<string, { start?: string; stop?: string }>;
  ties: Map<string, Set<number>>;
  stops: Map<string, Set<number>>;
  id: () => string;
  warn: Warn;
};

export function readInstrument(meta: Node, id: string, warn: Warn) {
  const name = value(meta, "part-name") || "Instrumento";
  const profile: Instrument = { id, name, writtenOffset: 0 };
  const abbreviation = value(meta, "part-abbreviation");
  if (abbreviation) {
    if (abbreviation.length <= 40) profile.abbr = abbreviation;
    else warn(name + " — abreviação acima de 40 caracteres. Consulte o original.");
  }
  const sounds: Context["sounds"] = new Map();
  const labels = new Map(all(meta, "score-instrument").map(item => [
    item.attrs.id, value(item, "instrument-name") || name,
  ]));
  for (const item of all(meta, "midi-instrument")) {
    const program = value(item, "midi-program");
    if (program && profile.program === undefined) profile.program = integer(program, 1, 128, "programa MIDI") - 1;
    const unpitched = value(item, "midi-unpitched");
    if (unpitched !== undefined) {
      const key = item.attrs.id;
      if (!key || sounds.has(key) || sounds.size >= 128) invalid("Mapa de percussão incompatível.");
      const midi = integer(unpitched, 1, 128, "percussão MIDI") - 1;
      sounds.set(key, { midi, name: (labels.get(key) ?? name).slice(0, 100) });
      profile.percussion = true;
    }
  }
  return { profile, sounds };
}

export function readTuning(node: Node, context: Context) {
  const { profile } = context;
  const lines = value(node, "staff-lines");
  const total = lines === undefined ? undefined : integer(lines, 1, 24, "linhas");
  if (total !== undefined) profile.lines = total;
  const tuning = all(node, "staff-tuning");
  // O capotraste faz parte do perfil inteiro. Alterá-lo depois da primeira
  // digitação invalidaria as posições anteriores e poderia trocar sua altura.
  const capoValue = value(node, "capo");
  const capo = capoValue === undefined ? profile.capo ?? 0 : integer(capoValue, 0, 48, "capotraste");
  if (profile.strings && capo !== (profile.capo ?? 0)) invalid("Mudança de capotraste incompatível com a afinação da parte.");
  if (!tuning.length) {
    if (capoValue !== undefined && !profile.strings) context.warn("Capotraste sem afinação de cordas. Confira a TAB.");
    return;
  }
  if (tuning.length > 24) invalid("Mais de 24 cordas na TAB.");
  // Aceitar também a convenção anterior de numerar a partir da linha 1,
  // mesmo quando há mais linhas de pauta do que cordas.
  const positions = tuning.map(entry => integer(entry.attrs.line, 1, 24, "linha da TAB"));
  const top = Math.max(...positions);
  if (top !== tuning.length && top !== total) invalid("Afinação incompleta na TAB.");
  const strings = Array<number>(tuning.length);
  for (const [i, entry] of tuning.entries()) {
    const index = top - positions[i]!;
    if (index >= tuning.length) invalid("Afinação incompleta na TAB.");
    if (strings[index] !== undefined) invalid("Afinação duplicada.");
    strings[index] = sound(pitch(entry, "tuning-"));
  }
  if (total !== undefined) {
    const hidden = new Set(all(node, "line-detail").filter(line => line.attrs["print-object"] === "no")
      .map(line => integer(line.attrs.line, 1, total, "linha oculta")));
    let visible = total;
    while (visible > 1 && hidden.has(visible)) visible--;
    if (hidden.size !== total - visible) context.warn("Confira as linhas ocultas no interior da pauta de TAB.");
    profile.lines = visible;
  }
  if (profile.strings && profile.strings.join() !== strings.join()) invalid("Mudança de afinação incompatível.");
  profile.strings = strings;
  profile.capo = capo;
  profile.frets = Math.max(profile.frets ?? 24, capo);
}

function hitFor(node: Node, unpitched: Node, head: Hit["head"], context: Context): { midi: number; id?: string } {
  const { profile, sounds, warn } = context;
  const key = child(node, "instrument")?.attrs.id;
  const spec = key ? sounds.get(key) : sounds.size === 1 ? [...sounds.values()][0] : undefined;
  if (!spec) invalid("Golpe sem destino MIDI. Revise o mapa de percussão na origem.");
  const step = value(unpitched, "display-step");
  const lines = profile.lines ?? 5;
  let line = Math.ceil(lines / 2);
  if (step && /^[A-G]$/.test(step)) {
    const octave = integer(value(unpitched, "display-octave"), 0, 9, "posição de percussão");
    const position = ((octave - 4) * 7 + "CDEFGAB".indexOf(step)) / 2;
    line = Math.min(lines, Math.max(1, Math.round(position)));
    if (line !== position) warn("Posição de percussão aproximada. Confira o mapa de golpes.");
  }
  profile.percussion = true;
  profile.kit ??= [];
  const found = profile.kit.find(item => item.midi === spec.midi && item.head === head && item.line === line);
  if (found) return found;
  // O perfil nativo exige uma tecla de entrada única, inclusive entre linhas.
  if (profile.kit.some(hit => hit.midi === spec.midi || (hit.line === line && hit.head === head))) {
    warn("Posição de percussão ambígua. Som mantido sem vínculo com um golpe do mapa.");
    return { midi: spec.midi };
  }
  if (profile.kit.length >= 128) invalid("Kit com mais de 128 golpes.");
  const hit = { id: context.id(), line, head, ...spec };
  profile.kit.push(hit);
  return hit;
}

export function readPitch(node: Node, context: Context): Pick<Note, "midi" | "hit" | "head" | "accidental" | "stem"> {
  const partial: Pick<Note, "hit" | "head" | "accidental" | "stem"> = {};
  const head = value(node, "notehead");
  if (head && head !== "normal") {
    const shape = lookup(heads, head);
    if (shape) partial.head = shape;
    else context.warn("Cabeça de nota sem equivalente.");
  }
  const accidental = value(node, "accidental");
  if (accidental) {
    const attributes = child(node, "accidental")!.attrs;
    if (["parentheses", "bracket", "cautionary", "editorial"].some(key => attributes[key] === "yes")) {
      context.warn("Acidente com apresentação especial. Confira a grafia.");
    }
    const name = lookup(accidentalNames, accidental);
    if (name) partial.accidental = name;
    else context.warn("Acidente gráfico sem equivalente.");
  }
  const stem = value(node, "stem");
  if (stem === "up" || stem === "down") partial.stem = stem;
  else if (stem) context.warn("Haste sem equivalente. Confira a direção e a visibilidade.");
  const drum = child(node, "unpitched");
  if (drum) {
    const hit = hitFor(node, drum, partial.head ?? "normal", context);
    if (hit.id) partial.hit = hit.id;
    return { ...partial, midi: hit.midi };
  }
  const written = required(node, "pitch");
  const alter = value(written, "alter");
  if (alter && !partial.accidental) {
    const name = ["bb", "b", "n", "#", "##"][Number(alter) + 2] as Note["accidental"];
    if (name) partial.accidental = name;
  }
  return { ...partial, midi: sound(pitch(written) - context.profile.writtenOffset) };
}

export function mark(event: MusicEvent, sign: string) {
  event.marks ??= [];
  if (!event.marks.includes(sign)) event.marks.push(sign);
}

function technical(node: Node, e: MusicEvent, { profile, warn }: Context) {
  const stringValue = value(node, "string");
  const fretValue = value(node, "fret");
  if (stringValue && fretValue && e.kind === "note") {
    const string = integer(stringValue, 1, 24, "corda");
    const fret = integer(fretValue, 0, 48, "casa");
    const open = profile.strings?.[string - 1];
    const capo = profile.capo ?? 0;
    const position = "Na TAB, a corda " + string + " na casa " + fret;
    if (open === undefined) {
      warn(position + " não tem afinação definida. Som preservado.");
    } else if (open + capo + fret !== e.midi) {
      warn(position + " indica MIDI " + (open + capo + fret) + ". Mantida a altura real MIDI " + e.midi + " sem digitação.");
    } else if (capo + fret > 48) {
      warn(position + " excede o limite de 48 casas com o capotraste. Som preservado.");
    } else {
      profile.frets = Math.max(profile.frets ?? 24, capo + fret);
      e.tab = { string, fret };
    }
  } else if (stringValue || fretValue) warn("Posição de TAB incompleta.");
  for (const sign of node.children) {
    if (sign.name !== "string" && sign.name !== "fret") warn("Técnica sem equivalente — " + sign.name + ".");
  }
}

function startsTie(node: Node) {
  return all(node, "tie").some(t => t.attrs.type === "start") ||
    all(node, "notations").some(group =>
      all(group, "tied").some(t => t.attrs.type === "start" || t.attrs.type === "continue"));
}

function rememberTie(node: Node, tone: Note, context: Context) {
  const played = all(node, "tie");
  const printed = all(node, "notations").flatMap(group => all(group, "tied"));
  if (!played.length && !printed.length) return;
  if (played.some(item => item.attrs["time-only"])) {
    context.warn("Ligadura restrita a certas passagens. Confira o ataque em cada repetição.");
  }
  if (printed.some(item => item.attrs.type === "let-ring")) {
    context.warn("Ressonância livre sem equivalente de execução. Confira a duração.");
  }
  if (!played.length && printed.some(item => item.attrs.type !== "let-ring")) {
    context.warn("Ligadura indicada apenas na grafia. Confira os ataques na cópia.");
  }
  const stop = played.some(item => item.attrs.type === "stop") ||
    printed.some(item => item.attrs.type === "stop" || item.attrs.type === "continue");
  for (const map of [startsTie(node) && context.ties, stop && context.stops]) {
    if (!map) continue;
    const pitches = map.get(tone.id) ?? new Set<number>();
    pitches.add(tone.midi);
    map.set(tone.id, pitches);
  }
}

export function chordTone(node: Node, base: Note, context: Context) {
  const tone: Note = {
    kind: "note", start: base.start, duration: base.duration, id: base.id, ...readPitch(node, context),
  };
  rememberTie(node, tone, context);
  base.extra ??= [];
  if (base.extra.length === 15) invalid("Mais de 16 notas no acorde.");
  const index = base.extra.length;
  base.extra.push(tone.midi);
  base.extraTabs?.push(null);
  for (const group of all(node, "notations")) {
    for (const item of group.children) {
      if (item.name === "technical") technical(item, tone, context);
      else if (item.name !== "tied") context.warn("Confira a notação individual da altura no acorde — " + item.name + ".");
    }
  }
  if (tone.tab) {
    if (base.tab?.string === tone.tab.string || base.extraTabs?.some(p => p && p.string === tone.tab!.string)) {
      context.warn("Corda repetida no acorde. Altura preservada sem posição de TAB.");
    } else setExtraTab(context.profile, base, index, tone.tab);
  }
  if (child(node, "lyric") || child(node, "unpitched") || tone.accidental) {
    context.warn("Confira as indicações individuais no acorde.");
  }
}

function lyrics(node: Node, note: Note, { warn }: Context, languages: (string | null)[]) {
  let number = 0;
  for (const lyric of all(node, "lyric")) {
    number++;
    const verse = lyric.attrs.number && /^\d+$/.test(lyric.attrs.number) ?
      integer(lyric.attrs.number, 1, 16, "estrofe") : number;
    if (verse > 16) invalid("Estrofes demais.");
    const extension = child(lyric, "extend");
    const parts = all(lyric, "text");
    let token = "";
    let elisions = 0;
    for (const item of lyric.children) {
      if (item.name === "elision") {
        token += "‿";
        elisions++;
      }
      if (item.name !== "text") continue;
      token += item.text;
      const lang = item.attrs["xml:lang"];
      if (!lang) continue;
      if (lang.length > 35 || !/^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/.test(lang)) {
        warn("Idioma da letra incompatível na estrofe " + verse + ".");
        continue;
      }
      while (languages.length < verse) languages.push(null);
      const prior = languages[verse - 1];
      if (prior && prior.toLowerCase() !== lang.toLowerCase()) {
        warn("Há mais de um idioma na estrofe " + verse + " desta voz. Foi mantido o primeiro.");
      } else languages[verse - 1] = lang;
    }
    if (extension && !token) token = "_";
    if ((parts.length && parts.length !== elisions + 1) || (extension && parts.length && extension.attrs.type !== "start")) {
      warn("Confira as elisões e extensões da letra.");
    }
    if (!token) continue;
    const type = all(lyric, "syllabic").at(-1)?.text.trim();
    if (type === "begin" || type === "middle") token += "-";
    note.lyrics ??= [];
    while (note.lyrics.length < verse) note.lyrics.push("");
    if (note.lyrics[verse - 1]) warn("Mais de uma sílaba na mesma estrofe e nota.");
    note.lyrics[verse - 1] = token;
    if (verse === 1) note.lyric = token;
  }
}

export function annotations(node: Node, e: MusicEvent, context: Context, languages: (string | null)[]) {
  const { warn } = context;
  if (e.kind === "note") {
    lyrics(node, e, context, languages);
    rememberTie(node, e, context);
  }
  for (const group of all(node, "notations")) {
    for (const item of group.children) {
      const name = item.name;
      if (name === "articulations" || name === "ornaments") {
        for (const sign of item.children) {
          const symbol = name === "articulations" ? lookup(articulations, sign.name) : lookup(ornaments, sign.name);
          if (symbol) mark(e, symbol);
          else warn("Sinal sem equivalente — " + sign.name + ".");
        }
      } else if (name === "slur") {
        const ends: { start?: string; stop?: string } = context.slurs.get(e.id) ?? {};
        const type = item.attrs.type;
        if (type === "start" || type === "stop") {
          if (ends[type]) warn("Há mais de uma ligadura de expressão na mesma nota.");
          ends[type] = item.attrs.number ?? "1";
          context.slurs.set(e.id, ends);
        } else warn("Confira a continuação da ligadura de expressão.");
      } else if (name === "tied") continue;
      else if (name === "dynamics") {
        for (const sign of item.children) {
          if (dynamics.has(sign.name)) mark(e, sign.name);
          else warn("Dinâmica sem equivalente — " + sign.name + ".");
        }
      } else if (name === "technical") technical(item, e, context);
      else if (name === "fermata") mark(e, name);
      else if (name === "arpeggiate") mark(e, "arpeggio");
      else if (name !== "tuplet" || !child(node, "time-modification")) warn("Notação sem equivalente — " + name + ".");
    }
  }
}

/** Contagem da entrada antes de combinar acordes, vozes e notas de ornamento. */
export function countNote(node: Node, source: Counts) {
  if (child(node, "grace")) source.grace++;
  else if (child(node, "rest")) {
    if (node.attrs["print-object"] !== "no") source.rests++;
  } else {
    source.notes++;
    if (child(node, "unpitched")) source.percussion++;
  }
  source.lyrics += all(node, "lyric").length;
  if (startsTie(node)) source.ties++;
  for (const notation of all(node, "notations")) {
    for (const t of all(notation, "technical")) if (child(t, "string") || child(t, "fret")) source.tabs++;
    for (const d of all(notation, "dynamics")) source.dynamics += d.children.length;
  }
}
