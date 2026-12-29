import type { Measure, MusicEvent } from "../../core/model";
import { analyzeChord, transposeChord } from "../../core/harmony";
import { readSpelling } from "../xml-harmony";
import { compare, fraction, subtract, sum, type Fraction } from "../../core/time";
import { all, child, integer, invalid, value, type Node } from "./xml-nodes";
import { readNavigation, tempos } from "./xml-form";
import { readFrame } from "./xml-frame";
import { mark, type Context } from "./xml-notes";
import { chordKinds, dynamics, lookup, symbol, type Warn } from "./xml-values";

function harmony(node: Node, warn: Warn, offset: number) {
  const root = child(node, "root");
  const bass = child(node, "bass");
  const kind = child(node, "kind");
  const quality = lookup(chordKinds, kind?.text.trim() ?? "");
  if (!root || !kind || all(node, "kind").length !== 1 || quality === undefined) {
    warn("Cifra sem equivalente.");
    return;
  }
  if (child(node, "degree") || child(node, "inversion")) {
    warn("Confira as alterações e a inversão da cifra.");
  }
  const written = symbol(root, "root") + quality + (bass ? "/" + symbol(bass, "bass") : "");
  const id = node.attrs.id;
  const rootText = child(root, "root-step")?.attrs.text;
  const bassText = bass && child(bass, "bass-step")?.attrs.text;
  const custom = kind.attrs["use-symbols"] === "yes" || node.attrs["print-object"] === "no";
  if (id && !custom && !child(node, "degree") && !child(node, "inversion")) {
    const original = readSpelling(id, offset, written, rootText, bassText, kind.attrs.text);
    if (original !== undefined) return original;
  }
  if (rootText !== undefined || bassText !== undefined || kind.attrs.text !== undefined || custom) {
    warn("Confira a apresentação personalizada da cifra na origem.");
  }
  // Manter a leitura das referências ASCII usadas nas exportações anteriores.
  if (id?.startsWith("SMchord-")) {
    const match = /^SMchord-P[1-9]\d*-N[1-9]\d*-([A-G][bs]?)(?:-([A-G][bs]?))?$/.exec(id);
    if (match) {
      const real = match[1]!.replace("s", "#") + quality + (match[2] ? "/" + match[2].replace("s", "#") : "");
      // A edição explícita da raiz ou do baixo fora do Solano tem prioridade.
      if (transposeChord(real, offset) === written) return real;
    }
    warn("A grafia de referência da cifra mudou. Confira a raiz e o baixo.");
  }
  const converted = analyzeChord(written, -offset);
  if (converted.review && offset % 12) warn("Cifra sem transposição automática. Confira a grafia em som real.");
  return converted.text;
}

type Pending = { apply: (event: MusicEvent) => void; key: string; staff: number; start: Fraction; next?: MusicEvent };
const key = (staff: number, voice: string | undefined, start: Fraction) =>
  [staff, start[0], start[1], voice ?? ""].join("/");

/** Ancorar pela posição musical, inclusive depois de um recuo ou de um offset. */
export function directions(context: Context, review: (staff: number, at: Fraction, event: MusicEvent | undefined) => void) {
  const { warn, source } = context;
  const speed = tempos(warn);
  const pending: Pending[] = [];
  const anchors = new Map<string, MusicEvent>();
  const waiting = new Map<string, Pending[]>();
  function anchor(staff: number, voice: string, event: MusicEvent) {
    for (const position of [key(staff, voice, event.start), key(staff, undefined, event.start)]) {
      if (!anchors.has(position)) anchors.set(position, event);
      // Uma cifra após backup pertence à voz que se segue. Reservar a
      // primeira âncora apenas como alternativa para offsets retroativos.
      for (const item of waiting.get(position) ?? []) item.next = event;
      waiting.delete(position);
    }
  }
  function read(node: Node, staff: number, bar: Measure, cursor: Fraction, divisions: number) {
    function position(item: Node) {
      const offset = integer(value(item, "offset") ?? "0", -100000000, 100000000, "deslocamento");
      const delta = fraction(Math.abs(offset), 4 * divisions);
      return offset < 0 ? subtract(cursor, delta) : sum([cursor, delta]);
    }
    const start = position(node);
    const voice = value(node, "voice");
    function attach(apply: Pending["apply"], at = start) {
      const target = key(staff, voice, at);
      const item = { key: target, apply, staff, start: at };
      pending.push(item);
      if (!waiting.has(target)) waiting.set(target, []);
      waiting.get(target)!.push(item);
    }
    if (node.name === "harmony") {
      source.chords++;
      attach(event => {
        const chord = harmony(node, warn, context.profile.writtenOffset);
        const frame = child(node, "frame");
        if (!chord) {
          if (frame) warn("Diagrama sem cifra de apoio compatível.");
          return;
        }
        if (event.kind === "rest" || event.chord) warn("Cifra sem nota de apoio disponível.");
        else {
          event.chord = chord;
          const diagram = frame && readFrame(frame, context);
          if (diagram) event.diagram = diagram;
        }
      });
      return;
    }
    const sound = node.name === "sound" ? node : child(node, "sound");
    // Em direction, offset desloca a impressão por padrão. O som só
    // acompanha com sound="yes". Um offset próprio de sound prevalece.
    const played = !sound || sound === node ? start :
      child(sound, "offset") ? position(sound) :
      child(node, "offset")?.attrs.sound === "yes" ? start : cursor;
    const commands = readNavigation(sound, warn);
    for (const { mark: name } of commands) attach(event => mark(event, name), played);
    let metronome: Node | undefined;
    for (const group of all(node, "direction-type")) {
      for (const sign of group.children) {
        if (sign.name === "dynamics") {
          for (const dynamic of sign.children) {
            source.dynamics++;
            if (dynamics.has(dynamic.name)) attach(event => mark(event, dynamic.name));
            else warn("Dinâmica sem equivalente — " + dynamic.name + ".");
          }
        } else if (sign.name === "words") {
          const words = sign.text.trim();
          if (commands.some(command => command.label === words)) continue;
          const keep = () => attach(event => {
            if (event.text) warn("Várias indicações de texto na mesma nota.");
            else event.text = sign.text;
          });
          if (!speed.begin(node, bar, start, words, keep)) keep();
        } else if (sign.name === "segno" || sign.name === "coda") {
          // O mesmo destino pode aparecer no desenho e no comando.
          // A cópia só tem uma âncora para ele. Priorizar a execução.
          if (!commands.some(command => command.mark === sign.name)) attach(event => mark(event, sign.name));
        } else if (sign.name === "rehearsal") {
          if (compare(start, [0, 1]) || bar.rehearsal) warn("Confira a posição da marca de ensaio.");
          bar.rehearsal = sign.text;
        } else if (sign.name === "metronome") {
          if (metronome) warn("Vários metrônomos na mesma direção.");
          metronome = sign;
        } else warn("Indicação sem equivalente — " + sign.name + ".");
      }
    }
    if (compare(start, played) && (commands.length || (metronome && sound?.attrs.tempo !== undefined))) {
      warn("Indicação escrita e som em posições diferentes. Confira as âncoras na cópia.");
    }
    speed.read(node, bar, start, played, metronome, sound);
  }
  function finish(extent: Fraction) {
    speed.finish(extent);
    for (const item of pending) {
      const event = item.next ?? anchors.get(item.key);
      review(item.staff, item.start, event);
      if (event) item.apply(event);
      else warn("Indicação sem âncora no tempo e na voz de origem.");
    }
  }
  return { anchor, read, finish };
}

export function barline(node: Node, bars: Measure[], warn: Warn) {
  const repeat = child(node, "repeat")?.attrs.direction;
  const style = value(node, "bar-style");
  const ending = child(node, "ending");
  if (ending && (!["1", "2"].includes(ending.attrs.number ?? "") ||
      !["start", "stop", "discontinue"].includes(ending.attrs.type ?? "") ||
      (ending.attrs.type === "start" && node.attrs.location !== "left"))) warn("Confira as casas de repetição.");
  if (child(node, "repeat")?.attrs.times) warn("Confira o número de repetições.");
  for (const bar of bars) {
    if (repeat === "forward") bar.bar = bar.bar === "repeatEnd" ? "repeatBoth" : "repeatStart";
    else if (repeat === "backward") bar.bar = bar.bar === "repeatStart" ? "repeatBoth" : "repeatEnd";
    else if (style === "light-light") bar.bar = "double";
    else if (style === "light-heavy") bar.bar = "end";
    else if (style && style !== "regular") warn("Barra de compasso sem equivalente.");
  }
  if (ending?.attrs.type === "start" && node.attrs.location === "left" && /^[12]$/.test(ending.attrs.number ?? "")) {
    return "volta" + ending.attrs.number;
  }
}
