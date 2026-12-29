import type { MusicEvent } from "./model";
import type { ChordAnalysis } from "./chord-data";
export { validateDiagram, type ChordDiagramData, type ChordAnalysis } from "./chord-data";
export { diagramGeometry } from "./chord-geometry";

const chromatic = {
  sharp: ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"],
  flat: ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"],
};
const solfege: Record<string, string> = {
  C: "Dó",
  D: "Ré",
  E: "Mi",
  F: "Fá",
  G: "Sol",
  A: "Lá",
  B: "Si",
};
const names: Record<string, number> = {
  c: 0,
  do: 0,
  d: 2,
  re: 2,
  e: 4,
  mi: 4,
  f: 5,
  fa: 5,
  g: 7,
  sol: 7,
  a: 9,
  la: 9,
  b: 11,
  si: 11,
};

function root(input: string) {
  // Fadd9 começa com F e add9. A sílaba Fa consumiria a primeira letra de add.
  const match = /^([DF](?=add|aug|alt|omit)|D(?:ó|o\u0301?)|R(?:é|e\u0301?)|Mi|F(?:á|a\u0301?)|Sol|L(?:á|a\u0301?)|Si|[A-G])(##|bb|♯♯|♭♭|𝄪|𝄫|[#♯♭b♮]| (?:sustenido|bemol|bequadro))?/iu.exec(input);
  if (!match) return null;
  const name = match[1]!;
  const key = name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const accidental = match[2]?.toLowerCase() ?? "";
  const flat = ["b", "♭", " bemol", "bb", "♭♭", "𝄫"].includes(accidental);
  const natural = accidental === "♮" || accidental === " bequadro";
  const double = ["##", "♯♯", "𝄪", "bb", "♭♭", "𝄫"].includes(accidental);
  const alter = natural || !accidental ? 0 : (flat ? -1 : 1) * (double ? 2 : 1);
  const step = chromatic.sharp[names[key]!]!;
  const pitch = names[key]! + alter;
  return { token:match[0], name, accidental, flat, natural, step, alter, pitch, tail: input.slice(match[0].length) };
}

// Separar graus, alterações e qualificadores sem interpretar um trecho de texto livre.
function quality(value:string) {
  let name=/^(?: maior| menor|mMaj(?=7)|maj|min|dim|aug|sus(?:2|4)?|[mMΔø°º+−-])/iu.exec(value)?.[0] ?? "";
  let rest=value.slice(name.length);
  const tensions:string[]=[], alterations:string[]=[];
  function degree(part:string) {
    const match=/^(add|omit|no)?([b#♭♯]?)(13|11|[245679])$/iu.exec(part);
    if (!match) return false;
    (match[2] || /^(no|omit)/i.test(part) ? alterations : tensions).push(part);
    return true;
  }
  if (rest.startsWith("6/9")) {
    tensions.push("6","9");
    rest=rest.slice(3);
  } else {
    const principal=/^(13|11|[245679])(?!\d)/.exec(rest)?.[0];
    if (principal) {
      tensions.push(principal);
      rest=rest.slice(principal.length);
      // Em português 7M e 7+ também indicam a sétima maior.
      if (principal==="7" && /^[M+]/.test(rest)) {
        name+=rest[0]!;
        rest=rest.slice(1);
      }
    }
  }
  if (!name) {
    const suspended=/^sus(?:2|4)?/i.exec(rest)?.[0];
    if (suspended) {
      name=suspended;
      rest=rest.slice(name.length);
    }
  }
  while (rest) {
    if (rest.startsWith("(")) {
      const end=rest.indexOf(")");
      if (end<0 || !rest.slice(1,end).split(",").every(term=>degree(term.trim()))) return null;
      rest=rest.slice(end+1);
    } else if (/^alt$/i.test(rest)) {
      alterations.push(rest);
      rest="";
    } else {
      const token=/^(?:(?:add|omit|no)[b#♭♯]?|[b#♭♯])(?:13|11|[245679])/iu.exec(rest)?.[0];
      if (!token || !degree(token)) return null;
      rest=rest.slice(token.length);
    }
  }
  return {quality:name.trim(),tensions,alterations};
}

function splitChord(text:string) {
  if (!text || text.length>128) return null;
  const original=text.trim();
  const match=/^(.*?)(\s*\/\s*)([^/]+)$/u.exec(original);
  const bass=match && root(match[3]!);
  const main=root(bass ? match![1]! : original);
  if (!main || bass?.tail) return null;
  const parts=quality(main.tail);
  if (!parts) return null;
  return {main, bass, parts, separator:bass ? match![2]! : ""};
}

// Apresentações diferentes podem ter o mesmo significado na exportação e no
// guia. A análise editável e o símbolo digitado conservam o texto original.
const aliases = new Map([
  [" maior", ""], [" menor", "m"], ["maj", ""], ["min", "m"], ["-", "m"], ["−", "m"],
  ["7M", "maj7"], ["7+", "maj7"], ["M7", "maj7"], ["Δ7", "maj7"], ["min7", "m7"],
  ["°", "dim"], ["º", "dim"], ["°7", "dim7"], ["º7", "dim7"], ["+", "aug"],
  ["m7(b5)", "m7b5"], ["m7(♭5)", "m7b5"], ["m7♭5", "m7b5"], ["ø", "m7b5"], ["ø7", "m7b5"],
]);

/** A escrita estruturada usa o mesmo reconhecimento da edição. A fundamental
 * e o baixo conservam o grau mesmo quando o acidente muda a oitava. */
export function chordNotation(text:string) {
  const split = splitChord(text);
  if (!split) return null;
  const suffix = split.main.tail;
  return { root:split.main, bass:split.bass, suffix, quality:aliases.get(suffix) ?? suffix };
}

export function parseChord(text:string):ChordAnalysis|null {
  const split=splitChord(text);
  if (!split) return null;
  const {main,bass,parts}=split;
  return {original:text,root:main.token,...parts,...(bass ? {bass:bass.token} : {})};
}

type Root = NonNullable<ReturnType<typeof root>>;

export type ChordSpelling = "auto" | "flat" | "sharp";

function shift(note: Root, interval: number, preferFlats: boolean, spelling: ChordSpelling) {
  const flat = spelling === "auto" ? note.flat || (!note.accidental && preferFlats) : spelling === "flat";
  const table = flat ? chromatic.flat : chromatic.sharp;
  const result = table[(note.pitch + interval + 24) % 12]!;
  const latin = note.name.length > 1;
  let base = latin ? solfege[result[0]!]! : result[0]!;
  if (note.name === note.name.toLowerCase()) base = base.toLowerCase();
  else if (latin && note.name === note.name.toUpperCase()) base = base.toUpperCase();
  if (note.name !== note.name.normalize("NFC")) base = base.normalize("NFD");
  if (result.length === 1) return base + (note.natural ? note.token.slice(note.name.length) : "");
  const sharp = result[1] === "#";
  if (note.accidental.startsWith(" ")) return base + (sharp ? " sustenido" : " bemol");
  if (/[♮♯♭𝄪𝄫]/u.test(note.accidental) || (latin && !note.accidental)) {
    return base + (sharp ? "♯" : "♭");
  }
  return base + result[1];
}

export function analyzeChord(text: string, semitones: number, spelling: ChordSpelling = "auto") {
  if (!Number.isSafeInteger(semitones)) throw new RangeError("O intervalo deve usar semitons inteiros.");
  const split=splitChord(text);
  if (!split) return {text,review:true};
  const interval=semitones%12;
  if (!interval) return {text,review:false};
  const {main,bass,separator}=split;
  const flats=main.flat || !!bass?.flat;
  const suffix=bass ? separator + shift(bass,interval,flats,spelling) : "";
  const result=shift(main,interval,flats,spelling) + main.tail + suffix;
  return {text:text.replace(text.trim(),result),review:false};
}

export function transposeChord(symbol: string, semitones: number, spelling: ChordSpelling = "auto"): string {
  return analyzeChord(symbol, semitones, spelling).text;
}

type Note=Extract<MusicEvent,{kind:"note"}>;

/** Editar a cópia da nota. Uma transposição consegue mudar o símbolo, mas a
 * escolha da digitação continua com o músico. O texto livre fica intocado. */
export function transposeHarmony(note:Note, semitones:number, spelling:ChordSpelling="auto") {
  if (!note.chord) {
    delete note.chordAnalysis;
    delete note.chordReview;
    delete note.diagram;
    return;
  }
  const result=analyzeChord(note.chord,semitones,spelling);
  if (!semitones) return;
  const previous=note.chordReview;
  const original=previous?.original ?? note.chord;
  const total=(previous?.semitones ?? 0)+semitones;
  if (!Number.isSafeInteger(total)) throw new RangeError("O intervalo acumulado é inválido.");
  const returns=total%12===0;
  const text=returns && previous ? original : result.text;
  if (text.length>128) throw new Error("A cifra transposta excede o limite de 128 caracteres.");
  const analysis=parseChord(text);
  note.chord=text;
  if (analysis) note.chordAnalysis=analysis;
  else delete note.chordAnalysis;
  if (!returns && (result.review || note.diagram)) {
    const reason=result.review ? (note.diagram ? "both" : "text") : "diagram";
    note.chordReview={original,semitones:total,reason};
  } else delete note.chordReview;
}
