import { IDBFactory } from "fake-indexeddb";
import { afterEach, expect, test, vi } from "vitest";
import { DraftStore } from "../../src/web/drafts";
import { createScore } from "../../src/web/music";

afterEach(() => { vi.unstubAllGlobals(); });
type Owned = DraftStore & { eraseOwner?: () => Promise<void> };

test("o encerramento limpa inclusive cópias antigas do aparelho sem apagar outras contas", async () => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  const personal = new DraftStore("ana", true);
  const session: Owned = new DraftStore("ana", false);
  const other = new DraftStore("bia", true);
  const project = createScore("Teste de exclusão", "flute", 1);
  await personal.cache("arquivo", project, 1);
  await session.cache("memoria", project, 1);
  await other.save("outra", project, 0);
  await session.eraseOwner?.();
  expect(await session.list()).toEqual([]);
  expect(await personal.list()).toEqual([]);
  expect((await other.list())[0]?.project).toEqual(project);
});

type Session = DraftStore & { releaseSharedModels?: () => void };

test("modelos pessoais são limpos no encerramento ou ao sair de aparelho compartilhado", async () => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  const keys = new Set([
    "solano:formacoes:local", "solano:formacoes:conta:ana", "solano:formacoes:conta:bia",
    "solano:formacoes:conta:local",
  ]);
  vi.stubGlobal("localStorage", { removeItem: (key: string) => keys.delete(key) });
  const personal: Session = new DraftStore("ana", true);
  const shared: Session = new DraftStore("local", false);
  personal.releaseSharedModels?.();
  expect(keys.has("solano:formacoes:conta:ana")).toBe(true);
  shared.releaseSharedModels?.();
  expect(keys.has("solano:formacoes:conta:local")).toBe(false);
  await personal.eraseOwner();
  expect([...keys]).toEqual(["solano:formacoes:local", "solano:formacoes:conta:bia"]);
});
