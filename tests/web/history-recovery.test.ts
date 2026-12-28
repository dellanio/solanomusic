import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { checkpoints, saveCheckpoint, restoreCheckpoint } from "../../src/web/cloud/checkpoints";
import { createScore } from "../../src/web/music";
import { save, localCatalog, trashLocal } from "../../src/web/storage";
import * as local from "../../src/web/cloud/local";

const rows = new Map<string, string>();
beforeEach(() => {
  rows.clear();
  vi.stubGlobal("localStorage", {
    get length() { return rows.size; }, key: (n: number) => [...rows.keys()][n] ?? null,
    getItem: (key: string) => rows.get(key) ?? null,
    setItem: (key: string, value: string) => rows.set(key, value),
    removeItem: (key: string) => rows.delete(key),
  });
});
afterEach(() => vi.unstubAllGlobals());

test("SM-27 · um marco quebrado não oculta o último íntegro nem permite apagar o registro", () => {
  const project = createScore("Controle", "flute", 2);
  const mark = saveCheckpoint(project);
  const key = "solano:marcos:" + project.score.id;
  const bad = JSON.stringify([{ ...mark, project: {} }, mark]);
  rows.set(key, bad);
  expect(checkpoints(project.score.id)).toEqual([mark]);
  const restored = restoreCheckpoint(project.score.id, mark.id);
  expect(restored.score.parts).toEqual(project.score.parts);
  expect(restored.score.id).not.toBe(project.score.id);
  expect(() => saveCheckpoint(project)).toThrow(/danificado/i);
  expect(rows.get(key)).toBe(bad);
});

test("SM-27 · a recuperação de visitante ignora a lixeira e revalida antes de abrir", () => {
  const project = createScore("Controle", "flute", 2);
  save(project);
  saveCheckpoint(project);
  const id = project.score.id;
  const key = local.prefix + id;
  const previous = rows.get(key)!;
  const library = localCatalog();
  const read = local as typeof local & { damagedLocal(visible: string[]): string[] };
  expect(read.damagedLocal([])).toEqual([]);
  rows.set(key, "{");
  expect(read.damagedLocal([])).toEqual([id]);
  rows.set(key, previous);
  expect(read.damagedLocal([])).toEqual([]);
  trashLocal(library[0]!);
  rows.set(key, "{");
  expect(read.damagedLocal([])).toEqual([]);
});
