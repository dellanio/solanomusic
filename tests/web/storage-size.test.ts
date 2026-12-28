import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { initial, library, loadScore, prefix, save } from "../../src/web/storage";
import { specimen } from "../../tools/qa/scale-project";

const active = "solano:atual";
class Shelf {
  values = new Map<string, string>();
  limit = Infinity;
  blocked = "";
  get length() { return this.values.size; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  getItem(key: string) { return this.values.get(key) ?? null; }
  removeItem(key: string) { this.values.delete(key); }
  setItem(key: string, value: string) {
    if (key === this.blocked) throw new DOMException("Sem acesso.", "SecurityError");
    if (value.length > this.limit) throw new DOMException("Sem espaço.", "QuotaExceededError");
    this.values.set(key, value);
  }
}
let shelf: Shelf;
beforeEach(() => {
  shelf = new Shelf();
  vi.stubGlobal("localStorage", shelf);
});
afterEach(() => { vi.unstubAllGlobals(); });

test("SM-58 mantém leitura e listagem das revisões anteriores em JSON", () => {
  const project = specimen("small");
  const key = prefix + project.score.id;
  const old = JSON.stringify({ project, updated: 57 });
  shelf.setItem(key, old);
  shelf.setItem(active, project.score.id);
  expect(library()).toEqual([{ id: project.score.id, title: project.score.title, updated: 57 }]);
  expect(initial()).toEqual(project);
  expect(shelf.getItem(key)).toBe(old);
});

test("SM-58 diante da cota tenta uma forma compacta e relê sem perder a revisão", () => {
  const p = specimen("small", 8);
  const key = prefix + p.score.id;
  shelf.limit = 45000;
  expect(JSON.stringify(p).length).toBeGreaterThan(shelf.limit);
  expect(() => save(p)).not.toThrow();
  expect(loadScore(p.score.id)).toEqual(p);
  expect(initial()).toEqual(p);
  expect(library()).toMatchObject([{ id: p.score.id, title: p.score.title }]);
  const saved = shelf.getItem(key)!;
  shelf.limit = 8;
  p.score.revision++;
  expect(() => save(p)).toThrow();
  expect(shelf.getItem(key)).toBe(saved);
  expect(loadScore(p.score.id).score.revision).toBe(8);
});

test("uma falha ao selecionar a obra não confirma nem sobrescreve a revisão", () => {
  const p = specimen("small", 4);
  const key = prefix + p.score.id;
  save(p);
  const previous = shelf.getItem(key)!;
  shelf.setItem(active, "outra");
  shelf.blocked = active;
  p.score.revision++;
  expect(() => save(p)).toThrow();
  expect(shelf.getItem(key) === previous).toBe(true);
  expect(shelf.getItem(active)).toBe("outra");
  p.score.id = "nova";
  expect(() => save(p)).toThrow();
  expect(shelf.getItem(prefix + p.score.id)).toBeNull();
});

test("uma entrada não pode abrir uma obra com o identificador de outra", () => {
  const project = specimen("small");
  shelf.setItem(prefix + "outra", JSON.stringify({ project, updated: 3 }));
  expect(() => loadScore("outra")).toThrow();
  expect(library()).toEqual([]);
});

test("recusa tamanho expandido impossível ou dados adulterados sem remover a revisão", () => {
  const p = specimen("small");
  const key = prefix + p.score.id;
  shelf.limit = 45000;
  expect(() => save(p)).not.toThrow();
  shelf.limit = Infinity;
  const packed = JSON.parse(shelf.getItem(key)!);
  for (const change of [{ bytes: 2 ** 31 }, { bytes: 100 }, { data: packed.data.slice(0, -8) }, { checksum: -1 }]) {
    const broken = JSON.stringify({ ...packed, ...change });
    shelf.setItem(key, broken);
    expect(() => loadScore(p.score.id)).toThrow();
    expect(shelf.getItem(key)).toBe(broken);
  }
});

test("ao editar o exemplo após falha na abertura, a revisão indisponível fica intacta", () => {
  const key = prefix + "aula-ritmo";
  const original = '{"project":';
  shelf.setItem(key, original);
  shelf.setItem(active, "aula-ritmo");
  const example = initial();
  example.score.revision++;
  save(example);
  expect(shelf.getItem(key)).toBe(original);
  expect(loadScore(example.score.id)).toEqual(example);
});
