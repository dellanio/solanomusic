import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { DraftStore, DraftConflictError } from "../../src/web/drafts";
import { createScore } from "../../src/web/music";

const work = () => createScore("Exercício", "flute", 1);

beforeEach(() => {
  vi.stubGlobal("indexedDB", new IDBFactory());
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe.each([true, false])("revisões locais, aparelho confiável = %s", (trusted) => {
  test("o envio já iniciado sobrevive à edição seguinte e à perda da confirmação", async () => {
    const store = new DraftStore("Ana", trusted);
    const p = work();
    const saving = store.save("aba-1", p, 8);
    p.score.title = "Segunda edição";
    const queued = store.save("aba-1", p, 8);
    const first = (await saving).operation!;
    expect(first.project.score.title).toBe("Exercício");
    expect(first.base).toBe(8);
    expect((await queued).operation).toEqual(first);

    const recovered = trusted ? new DraftStore("Ana", true) : store;
    const pending = await recovered.get("aba-1");
    expect(pending?.operation).toEqual(first);
    expect(pending?.project.score.title).toBe("Segunda edição");
    const next = (await recovered.ack("aba-1", first.operationId, 9))!;
    expect(next.operation?.base).toBe(9);
    expect(next.operation?.project.score.title).toBe("Segunda edição");
    expect(next.operation?.operationId).not.toBe(first.operationId);
    expect(await recovered.ack("aba-1", first.operationId, 9)).toEqual(next);
    const final = await recovered.ack("aba-1", next.operation!.operationId, 10);
    expect(final).toMatchObject({ base: 10, project: p, operation: null });
    expect(await recovered.save("aba-1", p, 10)).toEqual(final);
  });

  test("editar durante uma confirmação não regride a base e não modifica o objeto confirmado", async () => {
    const store = new DraftStore("Ana", trusted);
    const p = work();
    const first = await store.save("aba-1", p, 2);
    first.project.score.title = "Mutação externa";
    expect((await store.get("aba-1"))?.project.score.title).toBe("Exercício");
    const confirmed = store.ack("aba-1", first.operation!.operationId, 3);
    p.score.title = "Última versão";
    const newer = store.save("aba-1", p, 2);
    expect((await confirmed)?.operation).toBeNull();
    expect((await newer).operation).toMatchObject({ base: 3, project: p });
  });

  test("um preparo para a aula não substitui alterações locais e uma resposta tardia não recria a obra", async () => {
    const store = new DraftStore("Ana", trusted);
    const p = work();
    expect((await store.cache("ensaio", p, 4)).operation).toBeNull();
    const old = structuredClone(p);
    p.score.title = "Versão local";
    const d = await store.save("ensaio", p, 4);
    await expect(store.cache("ensaio", old, 5)).rejects.toThrow();
    await expect(store.save("ensaio", work(), 4)).rejects.toThrow();
    expect((await store.get("ensaio"))?.project).toEqual(p);
    await store.discard("ensaio");
    expect(await store.ack("ensaio", d.operation!.operationId, 5)).toBeUndefined();
    expect(await store.list()).toEqual([]);
  });
});

test("as contas e abas têm filas independentes inclusive com as mesmas chaves", async () => {
  const a = new DraftStore("A", true),
    b = new DraftStore("B", true);
  const p = work();
  await a.save("1", p, 3);
  expect(await b.list()).toEqual([]);
  expect(await b.get("1")).toBeUndefined();
  p.score.title = "Segunda aba";
  await a.save("2", p, 3);
  p.score.title = "Outro usuário";
  await b.cache("1", p, 12);
  expect((await new DraftStore("A", true).list()).map((d) => d.project.score.title).sort()).toEqual([
    "Exercício",
    "Segunda aba",
  ]);
  await a.discard("1");
  expect((await b.get("1"))?.project.score.title).toBe("Outro usuário");
});

test("duas abas que retomam a mesma cópia não sobrescrevem a gravação vencedora", async () => {
  const a = new DraftStore("Ana", true),
    b = new DraftStore("Ana", true);
  const p = work();
  await a.cache("mesma", p, 1);
  await b.get("mesma");
  p.score.title = "Em outra aba";
  await a.save("mesma", p, 1);
  p.score.title = "Minha alteração";
  await expect(b.save("mesma", p, 1)).rejects.toBeInstanceOf(DraftConflictError);
  await expect(b.discard("mesma")).rejects.toBeInstanceOf(DraftConflictError);
  expect((await a.get("mesma"))?.project.score.title).toBe("Em outra aba");
});

test("modo compartilhado não acessa os dados pessoais salvos no aparelho", async () => {
  const p = work();
  await new DraftStore("Ana", true).cache("1", p, 4);
  const session = new DraftStore("Ana", false);
  expect(await session.list()).toEqual([]);
  p.score.title = "Somente nesta sessão";
  await session.save("1", p, 4);
  expect(await new DraftStore("Ana", false).list()).toEqual([]);
  expect((await new DraftStore("Ana", true).get("1"))?.project.score.title).toBe("Exercício");
});

test("sem IndexedDB, o modo confiável avisa e o de memória permanece disponível", async () => {
  vi.stubGlobal("indexedDB", undefined);
  await expect(new DraftStore("Ana", true).save("1", work(), 0)).rejects.toThrow();
  const session = new DraftStore("Ana", false);
  await session.save("1", work(), 0);
  expect(await session.list()).toHaveLength(1);
});

test("abortar a transação após o put não confirma o rascunho nem estraga a versão anterior", async () => {
  const store = new DraftStore("Ana", true);
  const p = work();
  await store.cache("1", p, 5);
  const put = IDBObjectStore.prototype.put;
  vi.spyOn(IDBObjectStore.prototype, "put").mockImplementationOnce(function (this: IDBObjectStore, value) {
    const request = put.call(this, value);
    request.addEventListener("success", () => this.transaction.abort());
    return request;
  });
  p.score.title = "Sem espaço";
  await expect(store.save("1", p, 5)).rejects.toThrow();
  expect((await store.get("1"))?.project.score.title).toBe("Exercício");
  expect((await store.save("1", p, 5)).operation?.project).toEqual(p);
});

test("editar a obra recuperada não altera o conteúdo congelado para reenvio", async () => {
  const store = new DraftStore("Ana", true);
  await store.save("1", work(), 2);
  const draft = (await new DraftStore("Ana", true).get("1"))!;
  draft.project.score.title = "Novo título";
  expect(draft.operation!.project.score.title).toBe("Exercício");
  await expect(store.ack("1", draft.operation!.operationId, 9)).rejects.toThrow();
  expect((await store.get("1"))?.operation?.base).toBe(2);
});

test("obras corrompidas em disco ficam isoladas sem ocultar as demais", async () => {
  const put = IDBObjectStore.prototype.put;
  vi.spyOn(IDBObjectStore.prototype, "put").mockImplementationOnce(function (this: IDBObjectStore, value) {
    return put.call(this, { ...value, project: { score: {} } });
  });
  const store = new DraftStore("Ana", true);
  await store.save("quebrada", work(), 0);
  await store.save("inteira", work(), 0);
  const recovered = new DraftStore("Ana", true);
  await expect(recovered.get("quebrada")).rejects.toThrow();
  expect((await recovered.list()).map((x) => x.copyId)).toEqual(["inteira"]);
});

test("o sincronizador não adota o conteúdo gravado por outra aba sem reabertura explícita", async () => {
  const a = new DraftStore("Ana", true);
  const b = new DraftStore("Ana", true);
  const p = work();
  const first = await a.save("mesma", p, 2);
  expect(await a.current("mesma")).toEqual(first);
  await b.get("mesma");
  await b.ack("mesma", first.operation!.operationId, 3);
  await b.save("mesma", { ...p, score: { ...p.score, title: "Em outra aba" } }, 3);
  await a.list();
  await expect(a.current("mesma")).rejects.toBeInstanceOf(DraftConflictError);
  await expect(a.discard("mesma")).rejects.toBeInstanceOf(DraftConflictError);
  expect((await a.get("mesma"))?.project.score.title).toBe("Em outra aba");
  await b.discard("mesma");
  await expect(a.current("mesma")).rejects.toBeInstanceOf(DraftConflictError);
  await expect(a.discard("mesma")).rejects.toBeInstanceOf(DraftConflictError);
  await expect(a.save("mesma", p, 2)).rejects.toBeInstanceOf(DraftConflictError);
});

test.each([
  ["11111111-1111-4111-1111-111111111111", true],
  ["11111111-1111-4111-1111-11111111111x", false],
  ["incompleto", false],
] as const)("SM-60 · recuperar operação histórica %s sem trocar sua identidade", async (operationId, valid) => {
  const put = IDBObjectStore.prototype.put;
  vi.spyOn(IDBObjectStore.prototype, "put").mockImplementationOnce(function (this: IDBObjectStore, value) {
    const operation = { ...value.operation, operationId };
    delete operation.queued;
    return put.call(this, { ...value, operation });
  });
  const project = work();
  await new DraftStore("Ana", true).save("legado", project, 3);
  const reopened = new DraftStore("Ana", true);
  const { rows, damaged } = await reopened.inspect();
  expect(damaged).toBe(valid ? 0 : 1);
  if (!valid) return expect(rows).toHaveLength(0);
  expect(rows[0]?.operation).toEqual({ operationId, project, base: 3 });
  expect(await reopened.ack("legado", operationId, 4)).toMatchObject({ base: 4, operation: null, project });
});

test.each([true, false])("SM-58 recibo local sem expor o projeto ou a operação, confiável = %s", async trusted => {
  const store = new DraftStore("Ana", trusted);
  const p = work();
  const pending = store.saveReceipt("pauta", p, 3);
  p.score.title = "Alteração posterior";
  expect(await pending).toEqual({ base: 3, updated: expect.any(Number), pending: true });
  const row = (await store.beginSend("pauta"))!;
  expect(row.operation!.project.score.title).toBe("Exercício");
  row.project.score.title = "Alteração externa";
  expect(row.operation!.project.score.title).toBe("Exercício");
  const last = (await store.ack("pauta", row.operation!.operationId, 4))!;
  expect(await store.saveReceipt("pauta", last.project, 4))
    .toEqual({ base: 4, updated: last.updated, pending: false });
});
