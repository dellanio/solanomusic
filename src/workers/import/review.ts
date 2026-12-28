import { emptyCounts, type Counts } from "./diff";

export type Check = "anchors" | "durations" | "pitches" | "directions" | "measureLengths" | "links";
type LinkField = "chords" | "lyrics" | "dynamics" | "tabs" | "ties" | "tieStops" | "slurs" | "slurStops" | "hits";
type Counter = { checked: number; changed: number };
export type Difference = {
  kind: Check; field?: LinkField; measure: number; staff: number; voice?: number;
  source: string; result: string; sourceMeasure?: number;
};
export type Attacks = { source: number; result: number };
export type PercussionEntry = {
  staff: number; voice: number; name: string; midi: number; result: number | null;
  count: number; linked: boolean; line?: number; head?: string;
};
type Comparison = { source: Counts; result: Counts; attacks?: Attacks };
export type PartReview = Comparison & {
  name: string;
  measures: (Comparison & {
    measure: number; differences: number; notices?: string[]; percussionMap?: PercussionEntry[];
  })[];
  checks: Record<Check, Counter>;
  issues: Difference[];
  omitted: number;
};

export function partReview(name: string, measures: number): PartReview {
  const counter = () => ({ checked: 0, changed: 0 });
  const one = () => ({ ...emptyCounts(), parts: 1, measures: 1 });
  return {
    name, source: { ...one(), measures }, result: emptyCounts(),
    measures: Array.from({ length: measures }, (_, i) => ({
      measure: i + 1, source: one(), result: one(), differences: 0,
    })),
    checks: { anchors: counter(), durations: counter(), pitches: counter(),
      directions: counter(), measureLengths: counter(), links: counter() },
    issues: [], omitted: 0,
  };
}

/** O limite restringe os exemplos detalhados por parte. As contagens
 * continuam completas e permitem localizar inclusive uma barra posterior. */
export function remember(part: PartReview, difference: Difference) {
  part.measures[difference.measure - 1]!.differences++;
  if (part.issues.length >= 16) {
    part.omitted++;
    return false;
  }
  part.issues.push(difference);
  return true;
}
