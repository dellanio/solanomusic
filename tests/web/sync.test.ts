import { test, expect, vi } from "vitest";
import { createScore } from "../../src/web/music";
import { DraftStore } from "../../src/web/drafts";
import { ApiFailure, type Write } from "../../src/web/cloud/client";
import { Sync } from "../../src/web/cloud/sync";

test("SM25 reenvia o mesmo pedido após perda de confirmação, incluindo a edição subsequente", async () => {
  const writes: Write[] = [];
  const api = {
    read: vi.fn(),
    async append(w: Write) {
      writes.push(w);
      if (writes.length === 1) throw new ApiFailure(0);
      return { revision: w.base + 1, updated: 4 };
    },
  };
  const store = new DraftStore("A", false);
  const sync = new Sync(store, api);
  const p = createScore("Estudo", "clarinet", 1);
  await sync.edit(p);
  await sync.flush();
  expect(sync.snapshot().pending).toBe(true);
  expect(sync.snapshot().base).toBe(0);
  await sync.edit({ ...p, score: { ...p.score, title: "Atual" } });
  await sync.flush();
  expect(writes[0]?.operationId).toBe(writes[1]?.operationId);
  expect(writes[2]?.project.score.title).toBe("Atual");
  expect(sync.snapshot()).toMatchObject({ base: 2, pending: false });
  sync.dispose();
});
test("SM26 conflito preserva a versão do servidor e só cria outra obra por decisão explícita", async () => {
  const p = createScore("Online", "flute", 1);
  const remote = { project: p, revision: 2, updated: 10 };
  const api = {
    read: vi.fn().mockResolvedValue(remote),
    append: vi
      .fn()
      .mockRejectedValueOnce(new ApiFailure(409))
      .mockResolvedValueOnce({ revision: 1, updated: 20 }),
  };
  const store = new DraftStore("A", false);
  const sync = new Sync(store, api);
  await sync.attach({ ...remote, revision: 1 });
  const own = { ...p, score: { ...p.score, title: "Ensaio" } };
  await sync.edit(own);
  await sync.flush();
  expect(sync.snapshot().conflict?.project.score.title).toBe("Online");
  expect(api.append).toHaveBeenCalledTimes(1);
  const other = await sync.fork(own);
  expect(other.score.id).not.toBe(p.score.id);
  await sync.flush();
  expect(api.append.mock.calls[1]![0].base).toBe(0);
  expect(sync.snapshot().pending).toBe(false);
  expect((await store.list()).filter((d) => d.operation)).toEqual([]);
  sync.dispose();
});
test("uma sessão encerrada durante o envio não consome a fila nem troca a tela", async () => {
  const store = new DraftStore("A", false);
  const api = {
    read: vi.fn(),
    append: vi.fn(async () => {
      sync.dispose();
      return { revision: 1, updated: 8 };
    }),
  };
  const sync = new Sync(store, api);
  await sync.edit(createScore("Revisão", "flute", 1));
  await sync.flush();
  expect((await store.list())[0]?.operation).toBeTruthy();
});
test("Uma resposta de rede anterior jamais confirma a edição que falhou por falta de espaço", async () => {
  let reject!: (e: Error) => void;
  let start!: () => void;
  const started = new Promise<void>((resolve) => {
    start = resolve;
  });
  const delayed = new Promise<never>((_, fail) => {
    reject = fail;
  });
  const store = new DraftStore("A", false);
  const api = {
    read: vi.fn(),
    append: vi
      .fn()
      .mockImplementationOnce(() => {
        start();
        return delayed;
      })
      .mockResolvedValue({ revision: 1, updated: 10 }),
  };
  const sync = new Sync(store, api);
  const p = createScore("Primeira", "clarinet", 1);
  await sync.edit(p);
  const sending = sync.flush();
  await started;
  vi.spyOn(store, "saveReceipt").mockRejectedValueOnce(new Error("Sem espaço"));
  await sync.edit({ ...p, score: { ...p.score, title: "Segunda" } });
  reject(new ApiFailure(0));
  await sending;
  await sync.flush();
  expect(sync.snapshot()).toMatchObject({ localError: true, pending: true, localTime: 0 });
  expect(sync.snapshot().error).toContain("rascunho");
  expect(() => sync.assertSwitchable()).toThrow();
  expect(api.append).toHaveBeenCalledTimes(1);
  sync.dispose();
});

test("SM-51 só oferece a fila para a revisão confirmada da obra ativa", async () => {
  const p = createScore("Estudo da fila", "flute", 2);
  const sync = new Sync(new DraftStore("teste-fila", false), {
    append: vi.fn().mockResolvedValue({ revision: 19, updated: 20 }),
    read: vi.fn(),
  });
  const confirmed = Reflect.get(sync, "confirmedRevision");
  expect(confirmed).toBeTypeOf("function");
  const revision = (id = p.score.id) => confirmed.call(sync, id);
  expect(revision()).toBeUndefined();
  await sync.attach({ project: p, revision: 18, updated: 15 });
  expect(revision()).toBe(18);
  expect(revision("outra-obra")).toBeUndefined();
  await sync.edit({ ...p, score: { ...p.score, title: "Outra edição" } });
  expect(revision()).toBeUndefined();
  await sync.flush();
  expect(revision()).toBe(19);
  sync.dispose();
  expect(revision()).toBeUndefined();
});
