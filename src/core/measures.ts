import type { Project } from "./archive";
import type { Measure } from "./model";
import type { Fraction } from "./time";

export type MeasureAction =
  | { kind: "insert"; side: "before" | "after"; count?: number }
  | { kind: "duplicate" | "delete" | "join" }
  | { kind: "move"; to: number }
  | { kind: "split"; at: Fraction }
  | { kind: "signature"; meter?: Fraction; groups?: number[] | null; key?: string | null;
      clef?: NonNullable<Measure["clef"]> | null; bpm?: number | null }
  | { kind: "renumber"; number: number | null }
  | { kind: "pickup"; mode: "insert" | "convert" | "carry"; length: Fraction };

export type MeasurePreview = {
  project: Project;
  index: number;
  summary: string;
  warnings: string[];
  route: number[];
  requiresConfirmation: boolean;
};

export function measureNumber(_bars: readonly Measure[], index: number): number {
  return index + 1;
}

// Contrato provisório da prova de comportamento. Não alterar a obra.
export function previewMeasures(
  _project: Project, _index: number, _action: MeasureAction, _staffId?: string,
): MeasurePreview {
  throw new Error("Operação ainda indisponível.");
}
