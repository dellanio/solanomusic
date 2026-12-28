import type { AudioNote } from "../../core/play/plan";

/**
 * Limita a polifonia somente na prévia leve. Em acordes densos reserva espaço
 * primeiro para uma nota de cada parte que ataca no mesmo instante.
 */
export function lightNotes(notes: AudioNote[], polyphony = 24) {
  const selected: AudioNote[] = [];
  let active: number[] = [];
  for (let i = 0; i < notes.length;) {
    const at = notes[i]!.start;
    active = active.filter(end => end > at);
    const heard = new Set<string>();
    const leading: AudioNote[] = [];
    const other: AudioNote[] = [];
    while (i < notes.length && notes[i]!.start === at) {
      const note = notes[i++]!;
      (heard.has(note.partId) ? other : leading).push(note);
      heard.add(note.partId);
    }
    for (const note of leading.concat(other)) {
      if (active.length === polyphony) break;
      selected.push(note);
      active.push(note.end);
    }
  }
  return selected;
}
