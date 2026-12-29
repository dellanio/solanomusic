import { afterEach, beforeEach, expect, test, vi } from "vitest";
import * as storage from "../../src/web/storage";
import * as codec from "../../src/web/storage-codec";
import { specimen } from "../../tools/qa/scale-project";
import { createScore } from "../../src/web/music";
import { openLocal } from "../../src/web/cloud/local";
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
let quota: "normal" | "compact" | "minimal" = "normal";
beforeEach(() => {
  rows.clear();
  refuse = false;
  quota = "normal";
  vi.useFakeTimers();
  vi.stubGlobal("localStorage", {
    get length() { return rows.size; },
    key: (n: number) => [...rows.keys()][n] ?? null,
    getItem: (k: string) => rows.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (refuse || (quota !== "normal" && k.startsWith(storage.prefix) &&
        (JSON.parse(v).project || (quota === "minimal" && JSON.parse(v).preview))))
        throw new DOMException("Cota", "QuotaExceededError");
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

test("a ficha compacta é lida sem abrir o projeto e cede espaço à música sob cota", () => {
  const project = specimen("small", 8);
  project.layouts.composer = "Compositora de controle";
  const key = storage.prefix + project.score.id;
  quota = "compact";
  storage.save(project);
  const packed = JSON.parse(rows.get(key)!);
  expect(packed.preview).toMatchObject({
    revision: 8, card: { composer: project.layouts.composer, bars: 32 },
  });
  const read = vi.spyOn(codec, "restore");
  try {
    const [item] = storage.localCatalog();
    expect(item?.card.composer).toBe(project.layouts.composer);
    expect(read).not.toHaveBeenCalled();
  } finally {
    read.mockRestore();
  }
  expect(storage.loadScore(project.score.id)).toEqual(project);
  project.score.revision++;
  quota = "minimal";
  storage.save(project);
  expect(JSON.parse(rows.get(key)!).preview).toBeUndefined();
  expect(storage.initial()).toEqual(project);
  expect(storage.localCatalog()[0]?.card.composer).toBe(project.layouts.composer);
});

test.each(["normal", "compact", "minimal"] as const)(
  "SM-26 recusa a gravação de outra aba sobre uma revisão substituída (%s)", mode => {
    quota = mode;
    const score = createScore("Original", "flute", 2);
    const key = storage.prefix + score.score.id;
    storage.save(score);
    const first = storage.initial();
    const second = storage.loadScore(score.score.id);
    // Mesmo relógio e número de revisão. Só o conteúdo permite distinguir as gravações.
    first.score.title = "Edição A";
    second.score.title = "Edição B";
    storage.save(second);
    const saved = rows.get(key);
    expect(() => storage.save(first)).toThrow(/outra aba/);
    expect(rows.get(key) === saved).toBe(true);
    expect(storage.initial().score.title).toBe("Edição B");
  },
);

test.each(["abrir","renomear","excluir","organizar"] as const)(
  "SM-26 recusa %s por uma ficha antiga mesmo com título, data e revisão iguais", action => {
    const score = createScore("Leitura","flute",2);
    storage.save(score);
    const [item] = storage.localCatalog();
    const key = storage.prefix + score.score.id;
    const newer = JSON.parse(rows.get(key)!);
    newer.project.layouts.composer = "Outra edição";
    const raw = JSON.stringify(newer);
    rows.set(key,raw);
    const actions = {
      abrir: () => storage.selectedLocal(item!),
      renomear: () => storage.renameLocal(item!,"Outro nome"),
      excluir: () => storage.trashLocal(item!),
      organizar: () => storage.organizeLocal(item!,{folder:"Aula",favorite:false,tags:[]}),
    };
    expect(actions[action]).toThrow(/Atualize a biblioteca/);
    expect(rows.get(key) === raw).toBe(true);
    expect(storage.localTrash()).toEqual([]);
    expect(storage.localCatalog()[0]?.card.composer).toBe("Outra edição");
  },
);

test("SM-24 a falta de espaço ao trocar de obra preserva a seleção e ambas as partituras", () => {
  const first = createScore("A","flute",2);
  const second = createScore("B","piano",2);
  storage.save(first);
  storage.save(second);
  const list = storage.localCatalog();
  const before = new Map(rows);
  refuse = true;
  expect(openLocal(list.find(item=>item.id===second.score.id)!)).toEqual(second);
  expect(() => openLocal(list.find(item=>item.id===first.score.id)!)).toThrow(/espaço/);
  expect(rows).toEqual(before);
});

test.each(["restaurar","descartar"] as const)(
  "SM-26 a confirmação antiga não pode %s uma partitura substituída na lixeira", action => {
    const score = createScore("Leitura","flute",2);
    storage.save(score);
    saveCheckpoint(score);
    storage.trashLocal(storage.localCatalog()[0]!);
    const item = storage.localTrash()[0]!;
    const key = storage.prefix + score.score.id;
    const newer = JSON.parse(rows.get(key)!);
    newer.project.layouts.composer = "Edição recuperada em outra aba";
    rows.set(key,JSON.stringify(newer));
    const before = new Map(rows);
    expect(() => action==="restaurar" ? storage.recoverLocal(item) :
      storage.discardLocal(item,"EXCLUIR")).toThrow(/Atualize a biblioteca/);
    expect(rows).toEqual(before);
  },
);

test("SM-26 não recria na mesma chave uma partitura já removida em outra aba", () => {
  const score = createScore("Original", "flute", 2);
  const key = storage.prefix + score.score.id;
  storage.save(score);
  const first = storage.initial();
  rows.delete(key);
  rows.delete("solano:atual");
  expect(() => storage.save(first)).toThrow(/outra aba/);
  expect(rows.has(key)).toBe(false);
  expect(rows.has("solano:atual")).toBe(false);
});

test("SM-26 a leitura da biblioteca não autoriza gravar por cima da aba mais nova ou de seus marcos", () => {
  const score = createScore("Leitura", "flute", 2);
  storage.save(score);
  const first = storage.initial();
  const second = storage.initial();
  second.score.title = "Nova leitura";
  storage.save(second);
  for (let i=0;i<10;i++) saveCheckpoint(second);
  const key = "solano:marcos:" + score.score.id;
  const before = rows.get(key);
  expect(storage.localCatalog()[0]?.title).toBe("Nova leitura");
  expect(() => saveCheckpoint(first,"structure")).toThrow(/outra aba/);
  expect(rows.get(key) === before).toBe(true);
  expect(() => storage.save(first)).toThrow(/outra aba/);
});

test("SM-26 conferir novamente a base entre o JSON e a tentativa compactada", () => {
  const score = createScore("Primeira versão", "flute", 2);
  storage.save(score);
  const external = structuredClone(score);
  external.score.title = "Versão concorrente";
  const key = storage.prefix + score.score.id;
  const text = JSON.stringify({project:external,updated:Date.now()});
  const writer = vi.spyOn(localStorage, "setItem").mockImplementationOnce(() => {
    rows.set(key,text);
    throw new DOMException("Cota", "QuotaExceededError");
  });
  try {
    score.score.title = "Alteração durante a compressão";
    expect(() => storage.save(score)).toThrow(/outra aba/);
    expect(rows.get(key) === text).toBe(true);
  } finally { writer.mockRestore(); }
});

test("SM-26 a base acompanha uma edição sem espaço e a troca de ID inicia uma obra independente", () => {
  const score = createScore("Original", "flute", 2);
  storage.save(score);
  const edited = structuredClone(score);
  edited.score.title = "Correção";
  refuse = true;
  expect(() => storage.save(edited,score)).toThrow();
  refuse = false;
  storage.save(edited);
  expect(storage.initial().score.title).toBe("Correção");
  const copy = structuredClone(edited);
  copy.score.id = "outra-leitura";
  storage.save(copy,edited);
  expect(storage.loadScore(edited.score.id)).toEqual(edited);
  expect(storage.initial()).toEqual(copy);
});
