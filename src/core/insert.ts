import type { Score } from "./model";
import type { Fraction } from "./time";
export type Intent = {voiceId: string; id: string; start: Fraction; duration: Fraction; midi: number};
export const insert = (score: Score, intent: Intent) => score;
export const erase = (score: Score, id: string) => score;
export const setRestHidden = (score: Score, id: string, hidden: boolean) => score;
