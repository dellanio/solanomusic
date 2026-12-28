import type { Measure, MusicEvent } from "../../core/model";
import { compare, fraction, subtract, sum, type Fraction } from "../../core/time";
import { all, child, integer, invalid, value, type Node } from "./xml-nodes";
import { readFrame } from "./xml-frame";
import { mark, type Context } from "./xml-notes";
import { chordKinds, dynamics, lookup, symbol, type Warn } from "./xml-values";

function harmony(node: Node, warn: Warn) {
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
  return symbol(root, "root") + quality + (bass ? "/" + symbol(bass, "bass") : "");
}

type Pending = { apply: (event: MusicEvent) => void; key: string; next?: MusicEvent };
const key = (staff: number, voice: string | undefined, start: Fraction) =>
  [staff, start[0], start[1], voice ?? ""].join("/");

/** Ancorar pela posição musical, inclusive depois de um recuo ou de um offset. */
export function directions(context: Context) {
  const { warn, source } = context;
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
    const offset = integer(value(node, "offset") ?? "0", -100000000, 100000000, "deslocamento");
    const delta = fraction(Math.abs(offset), 4 * divisions);
    const start = offset < 0 ? subtract(cursor, delta) : sum([cursor, delta]);
    const target = key(staff, value(node, "voice"), start);
    function attach(apply: Pending["apply"]) {
      const item = { key: target, apply };
      pending.push(item);
      if (!waiting.has(target)) waiting.set(target, []);
      waiting.get(target)!.push(item);
    }
    if (node.name === "harmony") {
      source.chords++;
      const chord = harmony(node, warn);
      const frame = child(node, "frame");
      if (!chord && frame) warn("Diagrama sem cifra de apoio compatível.");
      if (chord) attach(event => {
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
    let bpm = Number(sound?.attrs.tempo ?? 0);
    if (sound && Object.keys(sound.attrs).some(k => k !== "tempo")) warn("Confira as instruções de execução.");
    for (const group of all(node, "direction-type")) {
      for (const sign of group.children) {
        if (sign.name === "dynamics") {
          for (const dynamic of sign.children) {
            source.dynamics++;
            if (dynamics.has(dynamic.name)) attach(event => mark(event, dynamic.name));
            else warn("Dinâmica sem equivalente — " + dynamic.name + ".");
          }
        } else if (sign.name === "words") {
          attach(event => {
            if (event.text) warn("Várias indicações de texto na mesma nota.");
            else event.text = sign.text;
          });
        } else if (sign.name === "segno" || sign.name === "coda") {
          attach(event => mark(event, sign.name));
        } else if (sign.name === "rehearsal") {
          if (compare(start, [0, 1]) || bar.rehearsal) warn("Confira a posição da marca de ensaio.");
          bar.rehearsal = sign.text;
        } else if (sign.name === "metronome") {
          if (!bpm && value(sign, "beat-unit") === "quarter" && !child(sign, "beat-unit-dot")) {
            bpm = Number(value(sign, "per-minute"));
          }
          if (!bpm) warn("Metrônomo sem andamento equivalente.");
        } else warn("Indicação sem equivalente — " + sign.name + ".");
      }
    }
    if (bpm || sound?.attrs.tempo !== undefined) {
      if (!Number.isFinite(bpm) || bpm < 20 || bpm > 320 || start[0] !== 0) {
        warn("Andamento fora dos limites ou no meio do compasso.");
      } else {
        if (!Number.isInteger(bpm)) warn("Andamento arredondado para BPM inteiro.");
        bar.bpm = Math.round(bpm);
      }
    }
  }
  function finish() {
    for (const item of pending) {
      const event = item.next ?? anchors.get(item.key);
      if (event) item.apply(event);
      else warn("Indicação sem âncora no tempo e na voz de origem.");
    }
  }
  return { anchor, read, finish };
}

export function barline(node: Node, bars: Measure[], warn: Warn) {
  const repeat = child(node, "repeat")?.attrs.direction;
  const style = value(node, "bar-style");
  if (child(node, "ending")) warn("Confira as casas de repetição.");
  if (child(node, "repeat")?.attrs.times) warn("Confira o número de repetições.");
  for (const bar of bars) {
    if (repeat === "forward") bar.bar = bar.bar === "repeatEnd" ? "repeatBoth" : "repeatStart";
    else if (repeat === "backward") bar.bar = bar.bar === "repeatStart" ? "repeatBoth" : "repeatEnd";
    else if (style === "light-light") bar.bar = "double";
    else if (style === "light-heavy") bar.bar = "end";
    else if (style && style !== "regular") warn("Barra de compasso sem equivalente.");
  }
}
