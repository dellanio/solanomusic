import type { Measure, MusicEvent } from "./model";
import { canBeam } from "./groups";
import { compare, subtract, sum, type Fraction } from "./time";
import { regularPulse } from "./play/timeline";

type Pattern = Pick<Measure, "meter" | "pickup" | "groups">;

/** Os limites vêm da grade original. Quebrar uma união ou inserir uma pausa
 * não reinicia a pulsação. Anacruses ocupam o fim do compasso teórico. */
export function beamRuns({meter, pickup, groups}: Pattern, events: readonly MusicEvent[]) {
  const [count, unit] = meter;
  const regular = regularPulse(meter);
  const span = unit <= 4 ? 1 : regular === 3 || count === 3 ? 3 : 2;
  const start = pickup ? subtract(meter, pickup) : [0, 1] as const;
  const boundaries: Fraction[] = [];
  let subtotal = 0;
  for (const n of groups ?? []) {
    subtotal += n;
    boundaries.push([subtotal, unit]);
  }
  function bucket(e: MusicEvent) {
    const at = start[0] ? sum([start, e.start]) : e.start;
    if (boundaries.length) return boundaries.findIndex(end => compare(at, end) < 0);
    return BigInt(at[0]) * BigInt(unit) / (BigInt(at[1]) * BigInt(span));
  }
  const runs: number[][] = [];
  let current: number[] = [];
  function flush() {
    if (current.length > 1) runs.push(current);
    current = [];
  }
  for (const [i, event] of events.entries()) {
    if (!canBeam(event)) { flush(); continue; }
    const previous = events[i - 1];
    if (previous && current.length) {
      const inTuplet = !!event.tuplet && previous.tuplet === event.tuplet;
      const boundary = previous.tuplet !== event.tuplet || (!inTuplet && bucket(previous) !== bucket(event));
      const stemConflict = previous.kind === "note" && event.kind === "note" &&
        previous.stem && event.stem && previous.stem !== event.stem;
      if (event.beam === "break" || stemConflict || (event.beam !== "join" && boundary)) flush();
    }
    current.push(i);
  }
  flush();
  return runs;
}
