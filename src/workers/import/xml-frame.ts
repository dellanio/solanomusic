import { diagramSchema } from "../../core/chord-data";
import { XmlError, all, integer, invalid, required, value, type Node } from "./xml-nodes";
import type { Context } from "./xml-notes";
import type { Note } from "./xml-values";

/** Um frame descreve somente a digitação. O som continua ancorado na nota,
 * e a afinação e o capotraste vêm dos atributos da pauta. */
export function readFrame(frame: Node, { profile, warn }: Context): Note["diagram"] {
  const strings = profile.strings;
  if (!strings || strings.length !== Number(value(frame, "frame-strings"))) {
    warn("Diagrama sem afinação compatível na pauta. Confira a cifra.");
    return;
  }
  try {
    const firstFret = integer(value(frame, "first-fret") ?? "1", 1, 48, "casa inicial");
    const frets: (number | null)[] = Array(strings.length).fill(null);
    const fingers = frets.slice();
    const notes = all(frame, "frame-note");
    if (!notes.length || notes.length > strings.length) invalid();
    const starts: number[] = [];
    const stops: number[] = [];
    for (const note of notes) {
      const string = integer(required(note, "string").text.trim(), 1, strings.length, "corda");
      const i = string - 1;
      if (frets[i] !== null) invalid();
      frets[i] = integer(required(note, "fret").text.trim(), 0, 48, "casa");
      const finger = value(note, "fingering");
      if (finger !== undefined) {
        if (/^[1-4]$/.test(finger) && frets[i]) fingers[i] = Number(finger);
        else warn("Dedo sem equivalente no diagrama. Casas preservadas.");
      }
      // A pestana começa na corda mais grave (maior número em MusicXML).
      for (const sign of all(note, "barre")) {
        if (sign.attrs.type === "start") starts.push(string);
        else if (sign.attrs.type === "stop") stops.push(string);
        else invalid();
      }
    }
    const data = { strings, capo: profile.capo ?? 0, firstFret, frets, fingers };
    const plain = diagramSchema.safeParse(data);
    if (!plain.success) invalid();
    if (starts.length || stops.length) {
      const from = stops[0]!;
      const to = starts[0]!;
      const fret = frets[from - 1];
      const finger = fingers[from - 1] ?? fingers[to - 1];
      if (starts.length === 1 && stops.length === 1 && fret === frets[to - 1] && finger) {
        const withBarre = diagramSchema.safeParse({ ...data, barre: { from, to, fret, finger } });
        if (withBarre.success) return withBarre.data;
      }
      warn("Pestana do diagrama sem equivalente. Confira as casas e os dedos.");
    }
    return plain.data;
  } catch (error) {
    if (!(error instanceof XmlError) || error.status !== 422) throw error;
    warn("Diagrama incompatível. Cifra preservada sem a digitação.");
  }
}
