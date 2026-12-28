import type { Project } from "../../core/archive";
import type { RegionPreview } from "../../core/selection/region";
import type { Fraction } from "../../core/time";

type Props = {
  p: Project; staffId: string; index: number; voice: number; start: Fraction;
  onApply: (preview: RegionPreview) => void; onCancel: () => void;
};

export function Region(_props: Props) {
  return <p role="status">Prévia da região indisponível.</p>;
}
