import { chordNotation, transposeChord } from "../core/harmony";
import { chordKinds } from "./import/xml-values";

const kinds = new Map(Object.entries(chordKinds));

type Root = NonNullable<ReturnType<typeof chordNotation>>["root"];

function degree({ step, alter, name }: Root) {
  const canonical = step + ["bb", "b", "", "#", "##"][alter + 2]!;
  return { step, alter, canonical, text:name === step ? undefined : name };
}

/** Só escrever harmony quando há correspondência para o símbolo inteiro. */
export function xmlHarmony(written: string) {
  const parsed = chordNotation(written);
  if (!parsed) return;
  const { suffix, quality } = parsed;
  const kind = kinds.get(quality);
  if (!kind) return;
  const root = degree(parsed.root);
  const bass = parsed.bass && degree(parsed.bass);
  const canonical = root.canonical + quality + (bass ? "/" + bass.canonical : "");
  return { root, bass, kind, canonical, text:suffix === quality ? undefined : suffix };
}

// A grafia exata inclui espaços, acentos combinantes e a forma do acidente.
// Guardar no identificador somente quando a escrita normalizada seria ambígua.
// Uma unidade UTF-16 ocupa quatro dígitos seguros para um ID MusicXML.
export function spellingId(real: string) {
  const plain = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(real);
  if (plain && kinds.has(plain[2]!)) {
    return (plain[1]! + (plain[3] ? "-" + plain[3] : "")).replaceAll("#", "s");
  }
  return "U" + real.split("").map(c=>c.charCodeAt(0).toString(16).padStart(4, "0")).join("");
}

export function readSpelling(id: string, offset: number, canonical: string,
  rootText: string | undefined, bassText: string | undefined, kindText: string | undefined) {
  const match = /^SMchord-P[1-9]\d*-N[1-9]\d*-U((?:[a-f\d]{4}){1,128})$/.exec(id);
  if (!match) return;
  const real = String.fromCharCode(...match[1]!.match(/.{4}/g)!.map(hex=>Number.parseInt(hex,16)));
  // Um ID antigo não pode sobrepor a edição da harmonia em outro programa.
  const written = xmlHarmony(transposeChord(real, offset));
  if (written?.canonical === canonical && written.root.text === rootText &&
      written.bass?.text === bassText && written.text === kindText) return real;
}
