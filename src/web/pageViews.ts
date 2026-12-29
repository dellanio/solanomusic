import type { Project } from "../core/archive";
import { layoutFor, pagePlan, proofPlan } from "../layout/part";

/** A tela larga pode compartilhar a prova se todos os compassos e partes
 * continuarem disponíveis para edição. */
export function pageViews(project: Project, partId?: string) {
  const layout = layoutFor(project, partId);
  const printPages = proofPlan(project, partId);
  return {
    proof: () => printPages,
    editor(columns: number) {
      if (columns === 4 && !layout.multiRest && !layout.studyParts) return printPages;
      return pagePlan(project, columns, partId, columns < 4);
    },
  };
}
