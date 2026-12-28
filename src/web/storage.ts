import type { Project } from "../core/archive";
import { demo } from "./music";
import { cardFor, type LibraryItem } from "../core/library";
import { compact } from "./storage-codec";
import { activeKey, editionDate, loadScore, prefix, selectedLocal } from "./cloud/local";
export {
  prefix, library, loadScore, localCatalog, organizeLocal, selectedLocal,
  localTrash, trashLocal, recoverLocal, discardLocal,
} from "./cloud/local";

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

function commit(id: string, text: string, select: boolean) {
  const key = prefix + id;
  const selecting = select && localStorage.getItem(activeKey) !== id;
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
  store(project, true);
}

export function renameLocal(item: LibraryItem, title: string) {
  const project = selectedLocal(item);
  const next = title.trim();
  if (!next || next.length > 1024) throw new Error("Preencha um título de até 1.024 caracteres.");
  if (project.score.title !== next) {
    project.score.title = next;
    project.score.revision++;
    store(project, false);
  }
  return project;
}

function store(project: Project, select: boolean) {
  const { id, title } = project.score;
  const updated = editionDate(id);
  const text = JSON.stringify({ project, updated });
  if (text.length <= 2 * 1024 * 1024) {
    try {
      commit(id, text, select);
      return;
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "QuotaExceededError")) throw error;
    }
  }
  const preview = { revision: project.score.revision, card: cardFor(project) };
  const include = JSON.stringify(preview).length <= 16 * 1024;
  const packed = compact(text, { id, title, updated, ...(include ? { preview } : {}) });
  try {
    commit(id, packed, select);
  } catch (error) {
    if (!include || !(error instanceof DOMException && error.name === "QuotaExceededError")) throw error;
    // Reusar o conteúdo comprimido e seus verificadores, sem comprimir a
    // obra inteira uma segunda vez quando só falta espaço para a ficha.
    const minimal = JSON.parse(packed);
    delete minimal.preview;
    commit(id, JSON.stringify(minimal), select);
  }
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
