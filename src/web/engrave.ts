import { fraction, type Fraction } from "../core/time";

/** Snap within the rhythmic part of a measure. Coordinates can be in any common scale. */
export function beatAt(x: number, left: number, right: number, meter: Fraction): Fraction {
  const [beats, unit] = meter;
  const beat = Math.floor(((x - left) / (right - left)) * beats);
  return fraction(Math.max(0, Math.min(beats - 1, beat)), unit);
}

const natural = [0, 2, 4, 5, 7, 9, 11];
const letters = "cdefgab";
const major = ["Cb", "Gb", "Db", "Ab", "Eb", "Bb", "F", "C", "G", "D", "A", "E", "B", "F#", "C#"];
const minor = [
  "Abm",
  "Ebm",
  "Bbm",
  "Fm",
  "Cm",
  "Gm",
  "Dm",
  "Am",
  "Em",
  "Bm",
  "F#m",
  "C#m",
  "G#m",
  "D#m",
  "A#m",
];
const lowerLine: Record<string, number> = {
  treble: 30,
  bass: 18,
  alto: 24,
  tenor: 22,
  percussion: 30,
};
const accidentals = ["bb", "b", "", "#", "##"];
const mod = (n: number, divisor: number) => ((n % divisor) + divisor) % divisor;

export function safeKey(key?: string) {
  return key && (major.includes(key) || minor.includes(key)) ? key : "C";
}

export function safeClef(clef?: string) {
  return clef && Object.hasOwn(lowerLine, clef) ? clef : "treble";
}

export function fifths(key: string) {
  const name = safeKey(key);
  return (name.endsWith("m") ? minor : major).indexOf(name) - 7;
}

function signature(letter: string, key: string) {
  const count = fifths(key);
  return (count > 0 ? "fcgdaeb" : "beadgcf").slice(0, Math.abs(count)).includes(letter)
    ? Math.sign(count)
    : 0;
}

export function pitchAt(y: number, bottom: number, gap: number, clef: string, key: string) {
  const step = lowerLine[safeClef(clef)]! + Math.round(((bottom - y) * 2) / gap);
  return pitchFromStep(step,key);
}

export function pitchFromStep(step: number, key: string) {
  const scaleDegree = mod(step, 7);
  return 12 * (Math.floor(step / 7) + 1) + natural[scaleDegree]! + signature(letters[scaleDegree]!, key);
}

/** Pick a diatonic spelling without changing the sounding pitch. */
export function spellPitch(midi: number, key: string, accidental?: string) {
  const preferred = fifths(key) < 0 ? -1 : 1;
  const choice = accidental === "n" ? "" : accidental;
  const candidates = [choice, "", accidentals[2 + preferred], accidentals[2 - preferred]];
  let fallback: { key: string; sign: string } | undefined;
  for (const sign of candidates) {
    if (sign === undefined || !accidentals.includes(sign)) continue;
    const offset = accidentals.indexOf(sign) - 2;
    const base = midi - offset;
    const letter = letters[natural.indexOf(mod(base, 12))];
    if (!letter) continue;
    const written = letter + sign + "/" + (Math.floor(base / 12) - 1);
    if (choice === sign) return { key: written, sign: sign || "n" };
    if (offset === signature(letter, key)) return { key: written, sign: "" };
    fallback ??= { key: written, sign: sign || "n" };
  }
  if (fallback) return fallback;
  throw new RangeError("Altura musical inválida.");
}

export function writtenDuration([num, den]: Fraction, tuplet?: number) {
  const value = (num / den) * (tuplet ? tuplet / 2 : 1);
  for (let dots = 0; dots <= 3; dots++) {
    const unit = (2 - 1 / 2 ** dots) / value;
    if (unit >= 0.5 && unit <= 1024 && Number.isInteger(Math.log2(unit))) {
      return { value: unit===0.5?"1/2":String(unit), dots };
    }
  }
  // The source duration remains exact (via VexFlow's durationOverride).
  return { value: String(2 ** Math.max(0, Math.min(10, Math.round(Math.log2(1 / value))))), dots: 0 };
}

/** A single gap in the model can require multiple rest glyphs, e.g. 5/8. */
export function restDurations(start: Fraction, duration: Fraction): Fraction[] {
  const [num, den] = duration;
  const ticks = (start[0] * den) / start[1];
  if (den > 1024 || num > 2 * den || !Number.isInteger(Math.log2(den)) || !Number.isInteger(ticks))
    return [duration];
  const { value, dots } = writtenDuration(duration);
  if ((2 - 1 / 2 ** dots) / (value==="1/2"?0.5:Number(value)) === num / den) return [duration];
  const parts: Fraction[] = [];
  for (let consumed = 0; consumed < num; ) {
    let chunk = 1;
    while (2 * chunk <= Math.min(num - consumed, den) && (ticks + consumed) % (2 * chunk) === 0) chunk *= 2;
    parts.push(fraction(chunk, den));
    consumed += chunk;
  }
  return parts;
}
