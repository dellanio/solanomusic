import { parseProject, type Project } from "../core/archive";
import { demo } from "./music";

export const prefix = "solano:obra:";
export function library() {
  const items: { title: string; id: string; updated: number }[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix)) continue;
      try {
        const { project, updated } = JSON.parse(localStorage.getItem(key)!);
        items.push({ id: key.slice(prefix.length), title: String(project.score.title), updated });
      } catch {
        /* Um item quebrado não deve esconder os demais. */
      }
    }
  } catch {
    /* Sem permissão de armazenamento local. */
  }
  return items.sort((a, b) => b.updated - a.updated);
}
export function loadScore(id: string) {
  const entry = JSON.parse(localStorage.getItem(prefix + id) ?? "null");
  if (!entry) throw new Error("Partitura indisponível neste navegador.");
  return parseProject(entry.project);
}

export function initial() {
  try {
    const id = localStorage.getItem("solano:atual");
    if (id) return loadScore(id);
  } catch {
    /* Preserva a revisão indisponível, não a sobrescreve. */
  }
  return demo();
}
export function save(project: Project) {
  localStorage.setItem(prefix + project.score.id, JSON.stringify({ project, updated: Date.now() }));
  localStorage.setItem("solano:atual", project.score.id);
}
export function download(title: string, extension: string, bytes: Uint8Array) {
  const blob = new Blob([new Uint8Array(bytes)], {
    type: extension === "mid" ? "audio/midi" : "application/octet-stream",
  });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = (title.replace(/[^\p{L}\p{M}\p{N} _-]/gu, "").trim() || "partitura") + "." + extension;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
