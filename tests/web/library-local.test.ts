import { afterEach, beforeEach, expect, test, vi } from "vitest";
import * as storage from "../../src/web/storage";
import { createScore } from "../../src/web/music";
import { saveCheckpoint } from "../../src/web/cloud/checkpoints";

type Item = { id: string; updated: number; revision: number; card: {
  folder: string; tags: string[]; favorite: boolean; version: number; composer: string;
} };
type Bin = Item & { trashId: string; expiresAt: number };
const shelf = storage as typeof storage & Partial<{
  localCatalog: () => Item[];
  organizeLocal: (item: Item, next: { folder: string; tags: string[]; favorite: boolean }) => void;
  trashLocal: (item: Item) => void;
  localTrash: () => Bin[];
  recoverLocal: (item: Bin) => void;
  discardLocal: (item: Bin, confirm: string) => void;
}>;

const rows = new Map<string, string>();
let refuse = false;
beforeEach(() => {
  rows.clear();
  refuse = false;
  vi.useFakeTimers();
  vi.stubGlobal("localStorage", {
    get length() { return rows.size; },
    key: (n: number) => [...rows.keys()][n] ?? null,
    getItem: (k: string) => rows.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (refuse) throw new DOMException("Cota", "QuotaExceededError");
      rows.set(k,v);
    },
    removeItem: (k: string) => rows.delete(k),
  });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

test("fichas locais separam títulos iguais, preservam a obra e resistem a gravações simultâneas", () => {
  const a = createScore("Estudo", "flute", 1);
  const b = createScore("Estudo", "guitar", 1);
  a.layouts.composer = "Aurélio";
  storage.save(a);
  vi.advanceTimersByTime(10);
  storage.save(b);
  const list = shelf.localCatalog?.() ?? [];
  expect(list.map(row => row.id)).toEqual([b.score.id, a.score.id]);
  const item = list[1]!;
  expect(item.card.composer).toBe("Aurélio");
  const before = rows.get(storage.prefix + a.score.id);
  const fields = { folder: "Escola", favorite: true, tags: ["Choro"] };
  shelf.organizeLocal!(item, fields);
  expect(() => shelf.organizeLocal!(item, { ...fields, folder: "Desatualizada" })).toThrow();
  expect(rows.get(storage.prefix + a.score.id)).toBe(before);
  expect(storage.initial()).toEqual(b);
  expect(shelf.localCatalog!()[0]?.card.favorite).toBe(false);
  const selected = shelf.localCatalog!()[1]!;
  expect(selected.card).toMatchObject(fields);
  vi.advanceTimersByTime(10);
  a.score.title = "Nome atualizado";
  a.score.revision++;
  storage.save(a);
  expect(shelf.localCatalog!()[0]?.card).toMatchObject(fields);
  expect(() => shelf.trashLocal!(selected)).toThrow();
  expect(storage.loadScore(a.score.id)).toEqual(a);
});

test("a lixeira local preserva os bytes sem duplicá-los e remove só a obra e seus marcos no prazo", () => {
  const a = createScore("Local", "piano", 1);
  storage.save(a);
  saveCheckpoint(a);
  const key = storage.prefix + a.score.id;
  const old = rows.get(key);
  const item = shelf.localCatalog?.()[0];
  expect(item).toBeDefined();
  refuse = true;
  expect(() => shelf.trashLocal!(item!)).toThrow();
  refuse = false;
  expect(storage.initial()).toEqual(a);
  shelf.trashLocal!(item!);
  expect(storage.library()).toEqual([]);
  expect(() => storage.loadScore(a.score.id)).toThrow();
  expect(storage.initial().score.id).not.toBe(a.score.id);
  expect(rows.get(key)).toBe(old);
  expect([...rows.values()].filter(v => v === old)).toHaveLength(1);
  const [first] = shelf.localTrash!();
  expect(first?.expiresAt).toBe(Date.now() + 30 * 86_400_000);
  expect(() => shelf.discardLocal!(first!, "")).toThrow();
  shelf.recoverLocal!(first!);
  expect(storage.loadScore(a.score.id)).toEqual(a);
  shelf.trashLocal!(shelf.localCatalog!()[0]!);
  expect(() => shelf.recoverLocal!(first!)).toThrow();
  vi.advanceTimersByTime(30 * 86_400_000);
  expect(shelf.localTrash!()).toEqual([]);
  expect(rows.has(key)).toBe(false);
  expect(rows.has("solano:marcos:" + a.score.id)).toBe(false);
});
