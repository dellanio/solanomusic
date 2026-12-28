import { measureNumber } from "../../core/measures";
import type { Measure, MusicEvent, Part } from "../../core/model";

/** Usar a numeração impressa inclusive em um recorte da obra. */
export function tuningLocation(measures:readonly Measure[], index:number, voice:number) {
  return measureNumber(measures,index) + ", voz " + (voice+1);
}

type Note = Extract<MusicEvent, { kind:"note" }>;
const pitches = (note: Note) => [note.midi, ...(note.extra ?? [])];

/** A marca pertence ao acorde, mas só as alturas comuns se prolongam.
 * Comparar as cabeças evita perder uma ligação parcial ou criar outra sem querer. */
export function checkTuningLinks(part: Part, pending: { target: Note; note: Note }[]) {
  if (!pending.some(({ target })=>target.marks?.includes("tie"))) return;
  const changes = new Map(pending.map(({ target, note })=>[target, note]));
  for (const staff of [part, ...(part.staves ?? [])]) {
    for (const [i, bar] of staff.measures.entries()) {
      for (const [v, voice] of bar.voices.entries()) {
        for (const [j, source] of voice.events.entries()) {
          if (source.kind !== "note" || !source.marks?.includes("tie")) continue;
          const dest = voice.events[j+1] ?? staff.measures[i+1]?.voices[v]?.events[0];
          if (dest?.kind !== "note") continue;
          const a = pitches(source), b = pitches(dest);
          const nextA = pitches(changes.get(source) ?? source);
          const nextB = pitches(changes.get(dest) ?? dest);
          if (a.some((pitch, x)=>b.some((other, y)=>(pitch === other) !== (nextA[x] === nextB[y])))) {
            throw new Error("Compasso " + tuningLocation(staff.measures, i, v) +
              ". Manter as casas mudaria uma ligadura de prolongamento. Mantenha a altura ou revise a digitação nas duas pontas.");
          }
        }
      }
    }
  }
}
