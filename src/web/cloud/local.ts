import { z } from "zod";
import type { Project } from "../../core/archive";
import { identifier } from "../../core/model";
import { cardFor, cardSchema, changePlacement, type LibraryItem, type Placement } from "../../core/library";
import { entry, restore, type Listing } from "../storage-codec";

export const prefix = "solano:obra:";
export const activeKey = "solano:atual";
const key = (id: string) => "solano:ficha:" + id;
const natural = z.number().int().nonnegative().safe();
const marker = z.object({ trashId: identifier, deletedAt: natural, expiresAt: natural }).strict();
const record = z.object({
  id: identifier, updated: natural, revision: natural, card: cardSchema,
  trash: marker.optional(),
}).strict();
type RecordItem = z.infer<typeof record>;
type Deleted = Listing & z.infer<typeof marker> & { revision: number };
const cache = new Map<string, Pick<RecordItem, "updated" | "revision" | "card"> & { text: string }>();
// Vincular cada ação ao conteúdo exibido, inclusive se o relógio se repetir.
// Nenhum desses bytes vai para a ficha persistida nem para a lixeira.
const snapshots = new WeakMap<Listing, string>();

function confirmedText(item: Listing) {
  const text = snapshots.get(item);
  if (!text || localStorage.getItem(prefix + item.id) !== text) changed();
  return text;
}

export class LocalConflictError extends Error {
  constructor() {
    super("A obra mudou em outra aba ou foi movida para a lixeira.");
  }
}

// Duas leituras do mesmo ID são independentes. As edições e o desfazer de
// uma mesma leitura compartilham apenas o último texto confirmado em disco.
type Base = { id: string; raw: string | null };
const bases = new WeakMap<Project, Base>();

export function bindLocalEdit(project: Project, previous: Project = project) {
  const id = project.score.id;
  const prior = bases.get(previous);
  const own = bases.get(project);
  const base = prior?.id === id ? prior : own?.id === id ? own : { id, raw: null };
  bases.set(project, base);
  return base;
}

export function assertLocalRevision(project: Project) {
  const base = bindLocalEdit(project);
  if (state(base.id)?.trash || localStorage.getItem(prefix + base.id) !== base.raw)
    throw new LocalConflictError();
  return base;
}

export class CatalogChangedError extends Error {}
function changed(): never {
  throw new CatalogChangedError("A obra mudou em outra janela. Atualize a biblioteca.");
}
function state(id: string) {
  const text = localStorage.getItem(key(id));
  if (!text) return;
  const meta = record.parse(JSON.parse(text));
  if (meta.id !== id) changed();
  return meta;
}
function remember(item: LibraryItem, trash?: z.infer<typeof marker>) {
  const { id, updated, revision, card } = item;
  const metadata = { id, updated, revision, card, trash };
  // Somente a pequena ficha é gravada. Uma falha de cota preserva os bytes
  // da partitura e o estado anterior da lixeira.
  localStorage.setItem(key(id), JSON.stringify(record.parse(metadata)));
  cache.delete(id);
}
function listing() {
  const items: Listing[] = [];
  const missing = new Set(cache.keys());
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const item = localStorage.key(i);
      if (!item?.startsWith(prefix)) continue;
      try {
        const text = localStorage.getItem(item);
        if (!text) continue;
        const raw = entry(item.slice(prefix.length), text);
        const { id, title, updated } = raw;
        missing.delete(id);
        if (raw.format !== "json" && raw.preview)
          cache.set(id, { text, updated, revision: raw.preview.revision, card: raw.preview.card });
        const row = { id, title, updated };
        snapshots.set(row, text);
        items.push(row);
      } catch {
        // Um item inválido não bloqueia as demais obras.
      }
    }
  } catch {
    // A biblioteca pode estar indisponível no modo privado.
  }
  for (const id of missing) cache.delete(id);
  return items.sort((a, b) => b.updated - a.updated);
}

function scan() {
  const active: Listing[] = [];
  const trash: Deleted[] = [];
  for (const item of listing()) {
    try {
      const meta = state(item.id);
      if (!meta?.trash || meta.updated !== item.updated) active.push(item);
      else {
        const deleted = { ...item, ...meta.trash, revision: meta.revision };
        snapshots.set(deleted, snapshots.get(item)!);
        if (deleted.expiresAt > Date.now()) trash.push(deleted);
        else remove(deleted);
      }
    } catch {
      // Sem uma ficha válida, nunca expurgar uma obra nem expor um descarte.
    }
  }
  return { active, trash };
}

export function library() {
  return scan().active;
}
export function localTrash() {
  return scan().trash.sort((a, b) => b.deletedAt - a.deletedAt);
}
export function loadScore(id: string) {
  return readScore(id, localStorage.getItem(prefix + id));
}
function readScore(id: string, text: string | null) {
  const raw = entry(id, text);
  const meta = state(id);
  if (meta?.trash && meta.updated === raw.updated) throw new Error("Esta partitura está na lixeira.");
  const project = restore(raw);
  bindLocalEdit(project).raw = text;
  return project;
}
export function localDamage(id: string) {
  if (!identifier.safeParse(id).success) return false;
  try {
    // A recuperação não pode revelar uma obra da lixeira ou reabrir
    // uma obra que outra aba já excluiu.
    if (state(id)?.trash || localStorage.getItem(prefix + id) === null) return false;
  } catch { return false; }
  try { loadScore(id); return false; } catch { return true; }
}

export function damagedLocal(visible: string[]) {
  const known = new Set(visible);
  const invalid: string[] = [];
  try {
    for (let index = 0; index < localStorage.length; index++) {
      const source = localStorage.key(index);
      if (!source?.startsWith(prefix)) continue;
      const id = source.slice(prefix.length);
      if (!known.has(id) && localDamage(id)) invalid.push(id);
    }
  } catch { /* O navegador pode bloquear a leitura do armazenamento. */ }
  return invalid;
}

// A lixeira altera a ficha, sem regravar os bytes da partitura.
// Favoritos, pasta e etiquetas não desvinculam a edição em outra aba.
export function localConflict(id: string, event: StorageEvent) {
  if (event.storageArea && event.storageArea !== localStorage) return false;
  if (event.key === prefix + id || event.key === null) return true;
  if (event.key !== key(id)) return false;
  try { return !!state(id)?.trash; }
  catch { return true; } // Não sobrescrever uma obra cuja ficha ficou ilegível.
}

export function editionDate(id: string) {
  const meta = state(id);
  if (meta?.trash && localStorage.getItem(prefix + id) !== null)
    throw new LocalConflictError();
  return Math.max(Date.now(), (meta?.updated ?? 0) + 1, (cache.get(id)?.updated ?? 0) + 1);
}
function describe(item: Listing, text: string): LibraryItem {
  const meta = state(item.id);
  const recent = cache.get(item.id);
  if (recent?.text === text) {
    // A pasta e as etiquetas podem ter mudado desde a gravação musical.
    const card = meta ? {
      ...recent.card, favorite: meta.card.favorite, folder: meta.card.folder,
      tags: meta.card.tags, version: meta.card.version,
    } : recent.card;
    return { ...item, card, revision: recent.revision };
  }
  const project = readScore(item.id, text);
  const value = { updated: item.updated, revision: project.score.revision, card: cardFor(project, meta?.card) };
  cache.set(item.id, { ...value, text });
  return { ...item, ...value };
}
export function localCatalog() {
  const items: LibraryItem[] = [];
  for (const row of library()) {
    try {
      const text = snapshots.get(row)!;
      const card = describe(row, text);
      snapshots.set(card, text);
      items.push(card);
    } catch {
      // Manter os bytes íntegros das outras obras acessíveis.
    }
  }
  return items;
}

function selected(item: LibraryItem) {
  const text = confirmedText(item);
  const { id, title, updated } = entry(item.id, text);
  const meta = state(id);
  if (item.updated !== updated || meta?.trash) changed();
  const value = describe({ id, title, updated }, text);
  if (item.revision !== value.revision) changed();
  return value;
}
export function selectedLocal(item: LibraryItem) {
  return readScore(selected(item).id, confirmedText(item));
}
// Consultar não é uma edição. Só registrar qual obra retomar ao recarregar.
export function openLocal(item: LibraryItem) {
  const project = selectedLocal(item);
  if (localStorage.getItem(activeKey) !== item.id) {
    try { localStorage.setItem(activeKey, item.id); }
    catch { throw new Error("Não foi possível trocar de obra neste navegador. Confira o espaço disponível."); }
  }
  return project;
}
export function organizeLocal(item: LibraryItem, input: Placement) {
  const current = selected(item);
  const card = changePlacement(current.card, item.card.version, input);
  if (!card) changed();
  remember({ ...current, card });
}

export function trashLocal(item: LibraryItem) {
  const current = selected(item);
  if (item.card.version !== current.card.version) changed();
  const deletedAt = Date.now();
  remember(current, {
    deletedAt, trashId: crypto.randomUUID(), expiresAt: deletedAt + 30 * 86_400_000,
  });
}
function verify(item: Deleted) {
  const current = state(item.id);
  if (!current?.trash || current.trash.trashId !== item.trashId || current.updated !== item.updated) changed();
  const raw = entry(item.id, confirmedText(item));
  if (raw.updated !== current.updated) changed();
  return { ...current, title: raw.title, trash: current.trash };
}
export function recoverLocal(item: Deleted) {
  const current = verify(item);
  if (current.trash.expiresAt <= Date.now()) throw new Error("O prazo de restauração terminou.");
  remember(current);
}
function remove(item: Deleted) {
  verify(item);
  localStorage.removeItem("solano:marcos:" + item.id);
  if (localStorage.getItem(activeKey) === item.id) localStorage.removeItem(activeKey);
  localStorage.removeItem(prefix + item.id);
  localStorage.removeItem(key(item.id));
  cache.delete(item.id);
}
export function discardLocal(item: Deleted, confirm: string) {
  if (confirm !== "EXCLUIR") throw new Error("Confirme a exclusão definitiva.");
  remove(item);
}
