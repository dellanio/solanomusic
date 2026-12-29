import type { Instrument } from "./instruments/profile";

type Profile = { writtenOffset: number };

/** O formato inicial identificava a bateria só pelo ID do instrumento. */
export function unpitched(instrument: Pick<Instrument, "id" | "version" | "percussion">) {
  return instrument.percussion ?? (instrument.id === "kit" && instrument.version === undefined);
}
export type View = "written" | "concert";

const names = ["Dó", "Dó♯", "Ré", "Ré♯", "Mi", "Fá", "Fá♯", "Sol", "Sol♯", "Lá", "Lá♯", "Si"] as const;

export function toWritten(midi: number, profile: Profile): number {
  if (!Number.isInteger(midi) || midi < 0 || midi > 127) throw new RangeError("Altura MIDI inválida.");
  const offset = profile.writtenOffset;
  if (!Number.isInteger(offset) || Math.abs(offset) > 48) throw new RangeError("Transposição inválida.");
  return midi + offset;
}

/** Rótulo cromático provisório. A grafia enarmônica depende da tonalidade. */
export function displayPitch(midi: number, profile: Profile, view: View): string {
  const pitch = toWritten(midi, view === "concert" ? { writtenOffset: 0 } : profile);
  const pitchClass = ((pitch % 12) + 12) % 12;
  return names[pitchClass]! + (Math.floor(pitch / 12) - 1);
}
