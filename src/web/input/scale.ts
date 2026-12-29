import { pitchFromStep, spellPitch } from "../engrave";

const letters = "cdefgab";
export const labels = ["Dó","Ré","Mi","Fá","Sol","Lá","Si"];

export function spelled(pitch: number, key: string) {
  const [name, octave] = spellPitch(pitch, key).key.split("/");
  const letter = letters.indexOf(name![0]!);
  const accidental = name!.slice(1).replaceAll("#","♯").replaceAll("b","♭");
  return {
    label: labels[letter]! + accidental + octave,
    step: Number(octave) * 7 + letter,
    octave: Number(octave),
  };
}

export function degree(pitch: number, key: string, delta: number) {
  const from = spelled(pitch, key);
  return pitchFromStep(from.step + delta, key);
}
