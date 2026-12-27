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
  const match = /^(D[óo]|R[ée]|Mi|F[áa]|Sol|L[áa]|Si|[A-G])([#♯♭b]| (?:sustenido|bemol))?/iu.exec(input);
  if (!match) return null;
  const name = match[1]!;
  const key = name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const accidental = match[2]?.toLowerCase() ?? "";
  const flat = ["b", "♭", " bemol"].includes(accidental);
  const pitch = names[key]! + (flat ? -1 : accidental ? 1 : 0);
  return { name, accidental, flat, pitch, tail: input.slice(match[0].length) };
}

// Aceitar somente qualidades e extensões identificáveis. Evita tratar texto como cifra.
function validQuality(value: string) {
  let depth = 0;
  for (const ch of value) {
    if (ch === "(" && ++depth > 1) return false;
    if (ch === ")" && --depth < 0) return false;
  }
  if (depth || /\(\)|^,|,$/.test(value)) return false;
  return /^(?:maj|min|dim|aug|sus|add|omit|no|alt| maior| menor|[mMΔø°º+−()0-9,-]|[b#♭♯](?=\d)|\/9)*$/i.test(
    value,
  );
}

type Root = NonNullable<ReturnType<typeof root>>;

function shift(note: Root, interval: number, preferFlats: boolean) {
  const table = note.flat || (!note.accidental && preferFlats) ? chromatic.flat : chromatic.sharp;
  const result = table[(note.pitch + interval + 24) % 12]!;
  const latin = note.name.length > 1;
  let base = latin ? solfege[result[0]!]! : result[0]!;
  if (note.name === note.name.toLowerCase()) base = base.toLowerCase();
  if (result.length === 1) return base;
  const sharp = result[1] === "#";
  if (note.accidental.startsWith(" ")) return base + (sharp ? " sustenido" : " bemol");
  if (note.accidental === "♯" || note.accidental === "♭" || (latin && !note.accidental)) {
    return base + (sharp ? "♯" : "♭");
  }
  return base + result[1];
}

export function analyzeChord(text: string, semitones: number) {
  if (!Number.isSafeInteger(semitones)) throw new RangeError("O intervalo deve usar semitons inteiros.");
  const original = text.trim();
  const bassMatch = /^(.*?)(\s*\/\s*)([^/]+)$/u.exec(original);
  const bass = bassMatch && root(bassMatch[3]!);
  const main = root(bass ? bassMatch![1]! : original);
  if (!main || bass?.tail || !validQuality(main.tail)) return { text, review: true };
  const interval = semitones % 12;
  if (!interval) return { text, review: false };
  const flats = main.flat || !!bass?.flat;
  const suffix = bass ? bassMatch![2]! + shift(bass, interval, flats) : "";
  const result = shift(main, interval, flats) + main.tail + suffix;
  return { text: text.replace(original, result), review: false };
}

export function transposeChord(symbol: string, semitones: number): string {
  return analyzeChord(symbol, semitones).text;
}
