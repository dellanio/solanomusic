import type { Instrument, KitHit } from "./profile";

type PercussionNote = {
  midi: number;
  head?: Exclude<KitHit["head"], "normal"> | undefined;
  hit?: string | undefined;
  tab?: unknown;
};

function findHit(instrument: Instrument, matches: (hit: KitHit) => boolean): KitHit {
  const hit = instrument.kit?.find(matches);
  if (!hit) throw new Error("Golpe ausente no mapa deste instrumento.");
  return { ...hit };
}

/** Linha 1 é a linha inferior. A cabeça normal é implícita no evento musical. */
export function resolveHit(
  instrument: Instrument, line: number, head: KitHit["head"] = "normal",
): KitHit {
  return findHit(instrument, hit => hit.line === line && hit.head === head);
}

export function hitById(instrument: Instrument, id: string): KitHit {
  return findHit(instrument, hit => hit.id === id);
}

/** A pré-escuta só precisa do instrumento. Não recebe a obra nem o cursor de inserção. */
export function previewHit(instrument: Instrument, id: string, play: (midi: number) => void): void {
  play(hitById(instrument, id).midi);
}

export function setHit(instrument: Instrument, note: PercussionNote, id: string): void {
  if (note.tab !== undefined) throw new Error("Uma nota com TAB não pode receber um golpe de percussão.");
  const hit = hitById(instrument, id);
  note.hit = hit.id;
  note.midi = hit.midi;
  if (hit.head === "normal") delete note.head;
  else note.head = hit.head;
}
