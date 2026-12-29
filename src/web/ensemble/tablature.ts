import type { Instrument } from "../../core/instruments/profile";
import { chordTabs, type TabPosition } from "../../core/instruments/tab";
import type { MusicEvent } from "../../core/model";

type Note = Extract<MusicEvent, { kind: "note" }>;

/** Cabeças pertencentes ao mesmo evento seguem a ordem da altura principal
 * e das adicionais. Usar o índice, pois duas cordas podem soar em uníssono. */
export function tabForHeads(instrument: Instrument, heads: readonly { event: MusicEvent }[]) {
  const remaining = new Map<Note, (TabPosition | null)[]>();
  return heads.map(({ event }) => {
    if (event.kind !== "note") return null;
    let tabs = remaining.get(event);
    if (!tabs) {
      tabs = chordTabs(instrument, event, true);
      remaining.set(event, tabs);
    }
    return tabs.shift() ?? null;
  });
}

/** Uma altura removida leva apenas sua própria digitação. */
export function toggleChordPitch(note: Note, midi: number) {
  if (!Number.isInteger(midi) || midi < 0 || midi > 127 || midi === note.midi) {
    throw new Error("Escolha outra altura.");
  }
  const index = note.extra?.indexOf(midi) ?? -1;
  if (index >= 0 && note.extra) {
    note.extra.splice(index, 1);
    note.extraTabs?.splice(index, 1);
    if (!note.extra.length) {
      delete note.extra;
      delete note.extraTabs;
    }
    return;
  }
  if ((note.extra?.length ?? 0) >= 15) throw new Error("O acorde já tem 16 alturas.");
  (note.extra ??= []).push(midi);
  note.extraTabs?.push(null);
}
