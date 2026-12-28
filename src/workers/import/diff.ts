export type Counts = {
  parts: number; measures: number; voices: number; notes: number; rests: number; chords: number;
  lyrics: number; dynamics: number; ties: number; tabs: number; percussion: number; grace: number;
};
export type XmlReport = { source: Counts; result: Counts; losses: string[]; warnings: string[] };

export function diff(_source: Counts, _result: Counts, _reference?: Partial<Counts>): XmlReport {
  throw new Error("Comparação MusicXML ainda não implementada.");
}
