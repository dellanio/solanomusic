import type { Project } from "../core/archive";
import { layoutFor, pagePlan, proofPlan } from "../layout/part";

/** A tela larga pode compartilhar a prova se todos os compassos e partes
 * continuarem disponíveis para edição. */
export function pageViews(project: Project, partId?: string) {
  const layout = layoutFor(project, partId);
  // O editor cria uma seleção por revisão, modo de leitura e parte.
  // Só as configurações, a impressão ou a tela compatível pedem a prova.
  let printPages: ReturnType<typeof proofPlan> | undefined;
  const proof = () => printPages ??= proofPlan(project, partId);
  return {
    proof,
    editor(columns: number) {
      if (columns === 4 && !layout.multiRest && !layout.studyParts) return proof();
      return pagePlan(project, columns, partId, columns < 4);
    },
  };
}
