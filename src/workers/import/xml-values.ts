import type { Measure, MusicEvent } from "../../core/model";
import { invalid, integer, value, type Node } from "./xml-nodes";

export type Note = Extract<MusicEvent, { kind: "note" }>;
export type Warn = (message: string) => void;

export const gradualPlayback = "Variação gradual com início e fim explícitos. O Verovio 6.5.0 pode mudar o andamento de uma vez. Ouça a curva no MIDI do SolanoMusic.";

export function tabPlayback({ writtenOffset, capo }: { writtenOffset: number; capo?: number | undefined }, warn: Warn) {
  const effects: string[] = [];
  if (writtenOffset) effects.push("a transposição pode ser aplicada de novo");
  if (capo) effects.push("o capotraste pode ser ignorado");
  if (effects.length) warn("Confira o som da TAB no Verovio 6.5.0, pois " + effects.join(" e ") + ".");
}

export const normalTypes: readonly string[] = ["whole", "half", "quarter", "eighth", "16th", "32nd", "64th", "128th"];
export const dynamics = new Set(["pppp", "ppp", "pp", "p", "mp", "mf", "f", "ff", "fff", "ffff", "sfz", "fp"]);
export const heads = { X: "x", CX: "circle-x", DI: "diamond", SQ: "square", TU: "triangle", TD: "inverted triangle", CI: "circled" };
export const accidentalNames = { "#": "sharp", b: "flat", n: "natural", "##": "double-sharp", bb: "flat-flat" };
export const alteration = { "#": 1, b: -1, n: 0, "##": 2, bb: -2 };
export const articulations = {
  accent: "accent", staccato: "staccato", tenuto: "tenuto", marcato: "strong-accent",
  staccatissimo: "staccatissimo", portato: "detached-legato", breath: "breath-mark", caesura: "caesura",
};
export const ornaments = {
  trill: "trill-mark", mordent: "mordent", invertedMordent: "inverted-mordent", turn: "turn", invertedTurn: "inverted-turn",
};
export const chordKinds = {
  "": "major", m: "minor", "7": "dominant", maj7: "major-seventh", m7: "minor-seventh",
  dim: "diminished", aug: "augmented", dim7: "diminished-seventh", "6": "major-sixth", m6: "minor-sixth",
  "9": "dominant-ninth", m9: "minor-ninth", maj9: "major-ninth", sus4: "suspended-fourth",
  sus2: "suspended-second", m7b5: "half-diminished", "5": "power",
};
export const clefs = {
  treble: ["G", 2], bass: ["F", 4], alto: ["C", 3], tenor: ["C", 4], percussion: ["percussion", undefined],
} as const;
export const major = ["Cb", "Gb", "Db", "Ab", "Eb", "Bb", "F", "C", "G", "D", "A", "E", "B", "F#", "C#"];
export const minor = ["Abm", "Ebm", "Bbm", "Fm", "Cm", "Gm", "Dm", "Am", "Em", "Bm", "F#m", "C#m", "G#m", "D#m", "A#m"];

export function lookup<T extends Record<string, string>>(map: T, name: string) {
  return (Object.keys(map) as (keyof T & string)[]).find(key => map[key] === name);
}

export function readClef(node: Node, warn: Warn): NonNullable<Measure["clef"]> {
  const sign = value(node, "sign");
  const line = value(node, "line");
  if (value(node, "clef-octave-change")) warn("Confira a oitava da clave.");
  if (sign === "TAB") return "treble";
  const key = (Object.keys(clefs) as (keyof typeof clefs)[]).find(k =>
    clefs[k][0] === sign && (!line || k === "percussion" || String(clefs[k][1]) === line));
  if (!key) warn("Clave incompatível. Confirme a clave de Sol.");
  return key ?? "treble";
}

export const naturalMidi = [0, 2, 4, 5, 7, 9, 11];
export function pitch(node: Node, prefix = "") {
  const step = value(node, prefix + "step");
  if (!step || !/^[A-G]$/.test(step)) invalid("Nota sem altura válida.");
  const octave = integer(value(node, prefix + "octave"), 0, 9, "oitava");
  const alter = integer(value(node, prefix + "alter") ?? "0", -2, 2, "alteração");
  return 12 * (octave + 1) + naturalMidi["CDEFGAB".indexOf(step)]! + alter;
}

export function sound(midi: number) {
  if (!Number.isInteger(midi) || midi < 0 || midi > 127) invalid("Som fora da extensão MIDI.");
  return midi;
}

export function symbol(node: Node, prefix: "root" | "bass") {
  const step = value(node, prefix + "-step");
  const alter = integer(value(node, prefix + "-alter") ?? "0", -2, 2, "cifra");
  if (!step || !/^[A-G]$/.test(step)) invalid("Cifra inválida.");
  return step + ["bb", "b", "", "#", "##"][alter + 2]!;
}

export function warnings() {
  const messages = new Set<string>();
  return {
    add(message: string) {
      if (messages.size < 128) messages.add(message);
      else messages.add("Há mais alertas. Revise as demais partes e compassos.");
    },
    list: () => [...messages],
  };
}
