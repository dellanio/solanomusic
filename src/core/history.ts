import type { Score } from "./model";
import type { Intent } from "./insert";
type State = { present: Score };
export const begin = (present: Score) => ({ present });
export const apply = (state: State, operation: string, note: Intent) => state;
export const undo = (state: State, operation: string) => state;
export const redo = (state: State, operation: string) => state;
