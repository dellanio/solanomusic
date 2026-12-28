import type { Project } from "../../core/archive";
import type { MeasurePreview } from "../../core/measures";

type Props = {
  p: Project;
  index: number;
  staffId: string;
  onApply: (plan: MeasurePreview) => void;
  onCancel: () => void;
};

// Contrato de integração enquanto a prova de comportamento falha.
export function Measures({ onCancel }: Props) {
  return <button type="button" onClick={onCancel}>Cancelar</button>;
}
