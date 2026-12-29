import { parseProject, type Project } from "../../core/archive";
import { uid } from "../music";
import { assertLocalRevision } from "./local";
const key = (score: string) => "solano:marcos:" + score;
export const reasons = {
  structure: "Antes de alterar a estrutura",
  restore: "Antes de restaurar",
  import: "Antes de importar",
  drive: "Antes de restaurar do Drive",
};
type Reason = keyof typeof reasons;
type Checkpoint = { id: string; updated: number; project: Project; reason?: Reason };

export function inspectCheckpoints(score: string) {
  const rows: Checkpoint[] = [];
  let damaged = 0;
  const text = localStorage.getItem(key(score));
  if (!text) return { rows, damaged };
  let items: unknown;
  try { items = JSON.parse(text); } catch { return { rows, damaged: 1 }; }
  if (!Array.isArray(items)) return { rows, damaged: 1 };
  for (const item of items) {
    try {
      const project = parseProject(item.project);
      const { id, updated, reason } = item;
      if (project.score.id !== score || typeof id !== "string" || !id || !Number.isSafeInteger(updated) ||
          (reason !== undefined && (typeof reason !== "string" || !Object.hasOwn(reasons, reason)))) {
        damaged++;
        continue;
      }
      rows.push({ id, updated, project, ...(reason ? { reason } : {}) });
    } catch { damaged++; }
  }
  return { rows, damaged };
}

export function checkpoints(score: string) {
  return inspectCheckpoints(score).rows;
}

export function saveCheckpoint(project: Project, reason?: Reason) {
  const entry = { id: uid(), updated: Date.now(), project: parseProject(project), ...(reason ? { reason } : {}) };
  const { rows, damaged } = inspectCheckpoints(project.score.id);
  if (damaged) throw new Error("Há marcos danificados. Baixe uma cópia para preservar a edição atual.");
  const next = JSON.stringify([entry, ...rows].slice(0, 10));
  assertLocalRevision(project);
  try {
    localStorage.setItem(key(project.score.id), next);
  } catch {
    throw new Error("Não há espaço no navegador. Baixe o projeto editável para guardar esta versão.");
  }
  return entry;
}

// Conferir somente a estrutura. Uma nova altura ou legenda não deve
// deslocar os dez marcos locais de uma obra.
export function structureChanged(before: Project, after: Project) {
  if (before.score.parts.length !== after.score.parts.length ||
      JSON.stringify(before.layouts.breaks) !== JSON.stringify(after.layouts.breaks)) return true;
  return before.score.parts.some((part, i) => {
    const next = after.score.parts[i]!;
    if (part.id !== next.id || part.instrumentId !== next.instrumentId ||
        (part.staves?.length ?? 0) !== (next.staves?.length ?? 0) ||
        part.staves?.some((staff, j) => staff.id !== next.staves?.[j]?.id) ||
        part.measures.length !== next.measures.length) return true;
    return part.measures.some((bar, j) => {
      const target = next.measures[j]!;
      return bar.id !== target.id || bar.meter[0] !== target.meter[0] || bar.meter[1] !== target.meter[1] ||
        bar.pickup?.[0] !== target.pickup?.[0] || bar.pickup?.[1] !== target.pickup?.[1] ||
        bar.groups?.join() !== target.groups?.join();
    });
  });
}

export function copyTitle(title: string) {
  const suffix = " (cópia)";
  // O arquivo mede o título em unidades UTF-16. Não separar o par de um símbolo.
  const stem = title.slice(0, 1024 - suffix.length).replace(/[\uD800-\uDBFF]$/, "");
  return (stem || "Partitura") + suffix;
}

export function copyOf(p: Project) {
  const copy = structuredClone(p);
  copy.score.id = uid();
  copy.score.title = copyTitle(p.score.title);
  copy.score.revision = 0;
  return copy;
}
export function restoreCheckpoint(score: string, id: string) {
  const entry = checkpoints(score).find((x) => x.id === id);
  if (!entry) throw new Error("Esta versão não está mais no navegador.");
  return copyOf(entry.project);
}
