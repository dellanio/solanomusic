import { validateProfile, type Instrument } from "./profile";

/** Corda ou ordem contada a partir de 1. Casa zero é a corda solta com o capo atual. */
export type TabPosition = { string: number; fret: number };
export type RetuneMode = "pitch" | "position";
type TabNote = {
  id?: string | undefined;
  midi: number;
  tab?: TabPosition | undefined;
  extra?: number[] | undefined;
  extraTabs?: (TabPosition | null)[] | undefined;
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
  checkMidi(midi + (instrument.pairs?.[tab.string - 1] ?? 0));
  return midi;
}

/** Alturas físicas de uma ordem. O evento musical continua com uma referência melódica. */
export function coursePitches(instrument: Instrument, tab: TabPosition): number[] {
  const pitch = tabPitch(instrument, tab);
  const interval = instrument.pairs?.[tab.string - 1];
  return interval == null ? [pitch] : [pitch, pitch + interval];
}

/** Ordem física, inclusive para afinações reentrantes. Não escolhe pelo músico. */
export function positions(instrument: Instrument, midi: number): TabPosition[] {
  checkMidi(midi);
  const { strings, capo, frets } = fretboard(instrument);
  return strings.flatMap((pitch, index) => {
    const fret = midi - (pitch + capo);
    const other = midi + (instrument.pairs?.[index] ?? 0);
    if (fret < 0 || capo + fret > frets || other < 0 || other > 127) return [];
    return [{ string: index + 1, fret }];
  });
}

/** Confere a altura de cada posição e impede duas casas simultâneas na mesma corda. */
export function validateTab(instrument: Instrument, note: TabNote): void {
  if (!note.tab && note.extraTabs === undefined) return;
  if (note.hit !== undefined) throw new Error("Um golpe de percussão não pode receber TAB.");
  const used = new Set<number>();
  function check(tab: TabPosition, pitch: number) {
    if (used.has(tab.string)) throw new Error("A corda " + tab.string + " já pertence a outra nota do acorde.");
    if (tabPitch(instrument, tab) !== pitch) throw new Error("Corda e casa incompatíveis com a nota.");
    used.add(tab.string);
  }

  if (note.tab) check(note.tab, note.midi);
  if (note.extraTabs) {
    if (!note.extra?.length || note.extraTabs.length !== note.extra.length) {
      throw new Error("As posições da TAB precisam acompanhar as alturas adicionais do acorde.");
    }
    const pitches = note.extra;
    note.extraTabs.forEach((tab, index) => {
      if (tab) check(tab, pitches[index]!);
    });
  }
}

export function setTab(instrument: Instrument, note: TabNote, tab: TabPosition): void {
  const midi = tabPitch(instrument, tab);
  validateTab(instrument, { ...note, midi, tab });
  note.midi = midi;
  note.tab = { ...tab };
}

/** O índice zero indica a primeira altura adicional. Desvincular mantém o som. */
export function setExtraTab(
  instrument: Instrument, note: TabNote, index: number, tab: TabPosition | null,
): void {
  if (!note.extra || !Number.isInteger(index) || index < 0 || index >= note.extra.length) {
    throw new RangeError("Altura adicional ausente no acorde.");
  }
  const extra = [...note.extra];
  const extraTabs: (TabPosition | null)[] = note.extraTabs ? [...note.extraTabs] : extra.map(() => null);
  extraTabs[index] = tab && { ...tab };
  if (tab) extra[index] = tabPitch(instrument, tab);
  validateTab(instrument, { ...note, extra, extraTabs });
  note.extra = extra;
  if (extraTabs.every(t => t === null)) delete note.extraTabs;
  else note.extraTabs = extraTabs;
}

// Calcular todas as posições antes de tocar na cópia de trabalho.
function refit(note: TabNote, next: Instrument, mode: RetuneMode) {
  const { strings, capo } = fretboard(next);
  function fit(current: TabPosition, pitch: number) {
    const { string } = current;
    const fret = mode === "pitch" ? pitch - openPitch(strings, string) - capo : current.fret;
    const tab = { string, fret };
    try {
      return { tab, midi: tabPitch(next, tab) };
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      const where = note.id ? " na nota " + note.id : "";
      throw new RangeError("Digitação impossível" + where + " na corda " + string + ".");
    }
  }
  const changes: Partial<TabNote> = note.tab ? fit(note.tab, note.midi) : {};
  if (note.extraTabs && note.extra) {
    const extra = [...note.extra];
    changes.extraTabs = note.extraTabs.map((current, index) => {
      if (!current) return null;
      const result = fit(current, extra[index]!);
      extra[index] = result.midi;
      return result.tab;
    });
    changes.extra = extra;
  }
  return changes;
}

function applyTuning(
  instrument: Instrument, notes: readonly TabNote[], next: Instrument, mode: RetuneMode,
) {
  if (mode !== "pitch" && mode !== "position") throw new Error("Escolha manter a altura ou a posição.");
  const { strings, capo, frets } = fretboard(next);
  const pending = notes.filter(note => note.tab || note.extraTabs).map(note => {
    validateTab(instrument, note);
    return { note, changes: refit(note, next, mode) };
  });

  // Apenas as extensões que acompanhavam o braço inteiro seguem a afinação.
  // Uma extensão personalizada, por exemplo para iniciantes, continua sendo do músico.
  const old = fretboard(instrument);
  if (instrument.low === Math.min(...old.strings) + old.capo && instrument.absoluteLow === instrument.low &&
      instrument.high === Math.max(...old.strings) + old.frets && instrument.absoluteHigh === instrument.high) {
    instrument.low = instrument.absoluteLow = Math.min(...strings) + capo;
    instrument.high = instrument.absoluteHigh = Math.min(127, Math.max(...strings) + frets);
  }
  instrument.strings = strings;
  if (next.capo !== undefined) instrument.capo = capo;
  for (const { note, changes } of pending) Object.assign(note, changes);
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
