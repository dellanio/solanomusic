import { erase, insert, setRestHidden, type Intent } from "./insert";
import { identifier, type Score } from "./model";

type Edit = Intent | { action: "erase"; id: string } | { action: "hide"; id: string; hidden: boolean };
type Entry = { operationId: string; before: Score; after: Score };
export type EditHistory = {
  readonly present: Score;
  readonly past: readonly Entry[];
  readonly future: readonly Entry[];
};

export function begin(present: Score): EditHistory {
  return { present, past: [], future: [] };
}

/** Pilhas locais de revisões imutáveis. O servidor terá sua própria sequência. */
export function apply(state: EditHistory, operationId: string, edit: Edit): EditHistory {
  identifier.parse(operationId);
  if ([...state.past, ...state.future].some(step => step.operationId === operationId)) {
    throw new Error("Operação já registrada.");
  }
  let after: Score;
  if (!("action" in edit)) after = insert(state.present, edit);
  else if (edit.action === "erase") after = erase(state.present, edit.id);
  else after = setRestHidden(state.present, edit.id, edit.hidden);
  const entry = { operationId, before: state.present, after };
  return { present: after, past: [...state.past, entry], future: [] };
}

function latest(stack: readonly Entry[], id: string): Entry {
  const top = stack.at(-1);
  if (!top || top.operationId !== id) throw new Error("Operação fora de ordem.");
  return top;
}

export function undo(state: EditHistory, operationId: string): EditHistory {
  const entry = latest(state.past, operationId);
  return { present: entry.before, past: state.past.slice(0, -1), future: [...state.future, entry] };
}

export function redo(state: EditHistory, operationId: string): EditHistory {
  const entry = latest(state.future, operationId);
  return { present: entry.after, past: [...state.past, entry], future: state.future.slice(0, -1) };
}
