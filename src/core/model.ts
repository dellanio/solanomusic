import type { Fraction } from "./time";

export type Score = { revision: number; parts: { measures: { voices: { events: { id: string; kind: string; start: Fraction; duration: Fraction }[] }[] }[] }[] };
export function parseScore(value: unknown) { return value as Score; }
