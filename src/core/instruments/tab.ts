import { validateProfile, type Instrument } from "./profile";

/** Corda ou ordem contada a partir de 1. Casa zero é a corda solta com o capo atual. */
export type TabPosition = { string: number; fret: number };
export type RetuneMode = "pitch" | "position";
type TabNote = {
  id?: string | undefined;
  midi: number;
  tab?: TabPosition | undefined;
  hit?: string | undefined;
};

function fretboard(instrument: Instrument) {
  const { strings, frets, capo = 0 } = instrument;
  if (!strings?.length || frets === undefined) throw new Error("Este instrumento não tem TAB.");
  if (!Number.isInteger(capo) || !Number.isInteger(frets) || capo < 0 || capo > frets) {
    throw new RangeError("Limite de casas ou capotraste inválido.");
  }
  return { strings, capo, frets };
}

function checkMidi(midi: number) {
  if (!Number.isInteger(midi) || midi < 0 || midi > 127) {
    throw new RangeError("A altura real deve estar entre 0 e 127.");
  }
}

function openPitch(strings: readonly number[], string: number) {
  const pitch = strings[string - 1];
  if (!Number.isInteger(string) || pitch === undefined) throw new RangeError("Corda inexistente.");
  checkMidi(pitch);
  return pitch;
}

/** Som real, sem aplicar novamente a transposição da pauta. */
export function tabPitch(instrument: Instrument, tab: TabPosition): number {
  const { strings, capo, frets } = fretboard(instrument);
  const pitch = openPitch(strings, tab.string);
  if (!Number.isInteger(tab.fret) || tab.fret < 0 || tab.fret + capo > frets) {
    throw new RangeError("Digitação impossível na corda " + tab.string + ".");
  }
  const midi = pitch + capo + tab.fret;
  checkMidi(midi);
  return midi;
}

/** Ordem física, inclusive para afinações reentrantes. Não escolhe pelo músico. */
export function positions(instrument: Instrument, midi: number): TabPosition[] {
  checkMidi(midi);
  const { strings, capo, frets } = fretboard(instrument);
  return strings.flatMap((pitch, index) => {
    const fret = midi - (pitch + capo);
    return fret >= 0 && capo + fret <= frets ? [{ string: index + 1, fret }] : [];
  });
}

export function setTab(instrument: Instrument, note: TabNote, tab: TabPosition): void {
  if (note.hit !== undefined) throw new Error("Um golpe de percussão não pode receber TAB.");
  const midi = tabPitch(instrument, tab);
  note.midi = midi;
  note.tab = { ...tab };
}

// Cada nota pertence à pauta e à TAB. Só aplicar depois que todas as posições forem viáveis.
function applyTuning(
  instrument: Instrument, notes: readonly TabNote[], next: Instrument, mode: RetuneMode,
) {
  if (mode !== "pitch" && mode !== "position") throw new Error("Escolha manter a altura ou a posição.");
  const { strings, capo } = fretboard(next);
  const pending = notes.flatMap(note => {
    if (!note.tab) return [];
    if (note.hit !== undefined || tabPitch(instrument, note.tab) !== note.midi) {
      throw new Error("Revise o vínculo entre a pauta e a TAB antes de alterar a afinação.");
    }
    const { string, fret } = note.tab;
    const newFret = mode === "pitch" ? note.midi - openPitch(strings, string) - capo : fret;
    const tab = { string, fret: newFret };
    try {
      const midi = tabPitch(next, tab);
      return [{ note, tab, midi }];
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      const where = note.id ? " na nota " + note.id : "";
      throw new RangeError("Digitação impossível" + where + " na corda " + string + ".");
    }
  });

  instrument.strings = strings;
  if (next.capo !== undefined) instrument.capo = capo;
  for (const { note, tab, midi } of pending) {
    note.tab = tab;
    note.midi = midi;
  }
}

export function retune(
  instrument: Instrument, notes: readonly TabNote[], string: number, pitch: number, mode: RetuneMode,
): void {
  const { strings } = fretboard(instrument);
  openPitch(strings, string);
  checkMidi(pitch);
  const tuning = [...strings];
  tuning[string - 1] = pitch;
  applyTuning(instrument, notes, validateProfile({ ...instrument, strings: tuning }), mode);
}

export function changeCapo(
  instrument: Instrument, notes: readonly TabNote[], capo: number, mode: RetuneMode,
): void {
  fretboard(instrument);
  applyTuning(instrument, notes, validateProfile({ ...instrument, capo }), mode);
}
