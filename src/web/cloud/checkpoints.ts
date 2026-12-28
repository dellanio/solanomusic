import { parseProject, type Project } from "../../core/archive";
import { uid } from "../music";
const key = (score: string) => "solano:marcos:" + score;
type Checkpoint = { id: string; updated: number; project: Project };
export function checkpoints(score: string): Checkpoint[] {
  const items: unknown = JSON.parse(localStorage.getItem(key(score)) ?? "[]");
  if (!Array.isArray(items)) throw new Error("Não foi possível abrir o histórico local.");
  return items.map((item) => {
    const project = parseProject(item.project);
    if (project.score.id !== score || typeof item.id !== "string" || !Number.isFinite(item.updated))
      throw new Error("Ponto de restauração inválido.");
    return { id: item.id, updated: item.updated, project };
  });
}
export function saveCheckpoint(project: Project) {
  const entry = { id: uid(), updated: Date.now(), project: parseProject(project) };
  const previous = checkpoints(project.score.id);
  try {
    localStorage.setItem(key(project.score.id), JSON.stringify([entry, ...previous].slice(0, 10)));
  } catch {
    throw new Error("Não há espaço no navegador. Baixe o projeto editável para guardar esta versão.");
  }
  return entry;
}
export function copyOf(p: Project) {
  const copy = structuredClone(p);
  copy.score.id = uid();
  copy.score.title = (p.score.title.slice(0, 1000) || "Partitura") + " (cópia)";
  copy.score.revision = 0;
  return copy;
}
export function restoreCheckpoint(score: string, id: string) {
  const entry = checkpoints(score).find((x) => x.id === id);
  if (!entry) throw new Error("Esta versão não está mais no navegador.");
  return copyOf(entry.project);
}
