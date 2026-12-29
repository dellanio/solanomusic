import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { DraftStore } from "../../src/web/drafts";
import { createScore } from "../../src/web/music";

beforeEach(() => { vi.stubGlobal("indexedDB", new IDBFactory()); });
afterEach(() => { vi.unstubAllGlobals(); });

type Personal = DraftStore & { forgetConfirmed?: (id?: string) => Promise<number> };

for (const trusted of [true, false]) {
  test("limpa somente cópias confirmadas da obra e da conta selecionadas · " + (trusted ? "disco" : "memória"), async () => {
    const a: Personal = new DraftStore("ana", trusted);
    const b = new DraftStore("bia", trusted);
    const project = createScore("Flauta", "flute", 2);
    const other = createScore("Outro estudo", "flute", 2);
    await a.cache("1", project, 2);
    await a.cache("2", other, 3);
    await a.save("3", project, 2);
    await b.cache("1", project, 2);
    const before = await a.get("3");
    await a.forgetConfirmed?.(project.score.id);
    expect(await a.get("1")).toBeUndefined();
    expect((await a.get("2"))?.base).toBe(3);
    expect(await b.get("1")).toMatchObject({ project, base: 2 });
    expect(await a.forgetConfirmed?.()).toBe(1);
    expect(await a.list()).toEqual([before]);
  });
}

test("uma alteração gravada em outra aba nunca é apagada por uma limpeza atrasada", async () => {
  const first: Personal = new DraftStore("ana", true);
  const second = new DraftStore("ana", true);
  const project = createScore("Rascunho", "flute", 1);
  await first.cache("aba", project, 1);
  await second.get("aba");
  project.score.title = "Edição sem envio";
  const pending = await second.save("aba", project, 1);
  expect(await first.forgetConfirmed?.()).toBe(0);
  expect(await first.get("aba")).toEqual(pending);
});
