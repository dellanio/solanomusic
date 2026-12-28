import type { Project } from "../core/archive";
import { demo } from "./music";
import { compact, entry, restore, type Listing } from "./storage-codec";

export const prefix = "solano:obra:";
const activeKey = "solano:atual";

export function library() {
  const items: Listing[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix)) continue;
      try {
        const { id, title, updated } = entry(key.slice(prefix.length), localStorage.getItem(key));
        items.push({ id, title, updated });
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
  return restore(entry(id, localStorage.getItem(prefix + id)));
}

export function initial() {
  try {
    const id = localStorage.getItem(activeKey);
    if (id) return loadScore(id);
  } catch {
    /* Preserva a revisão indisponível, não a sobrescreve. */
  }
  const example = demo();
  try {
    if (localStorage.getItem(prefix + example.score.id) === null) return example;
  } catch {
    /* Sem acesso para saber se a revisão já existe. */
  }
  // A primeira edição do exemplo não pode substituir uma revisão existente.
  example.score.id = crypto.randomUUID();
  return example;
}

function commit(id: string, text: string) {
  const key = prefix + id;
  const selecting = localStorage.getItem(activeKey) !== id;
  const previous = selecting ? localStorage.getItem(key) : null;
  // A substituição de uma única chave é atômica, inclusive se faltar espaço.
  localStorage.setItem(key, text);
  if (!selecting) return;
  try {
    localStorage.setItem(activeKey, id);
  } catch (error) {
    // Desfaz só nossa gravação se outra aba ainda não tiver trocado a obra.
    if (localStorage.getItem(key) === text) {
      if (previous === null) localStorage.removeItem(key);
      else localStorage.setItem(key, previous);
    }
    throw error;
  }
}

export function save(project: Project) {
  const { id, title } = project.score;
  const updated = Date.now();
  const text = JSON.stringify({ project, updated });
  if (text.length <= 2 * 1024 * 1024) {
    try {
      commit(id, text);
      return;
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "QuotaExceededError")) throw error;
    }
  }
  commit(id, compact(text, { id, title, updated }));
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
