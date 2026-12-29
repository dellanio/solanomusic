import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Account } from "../../../src/web/cloud/session";
import type { DraftStore } from "../../../src/web/drafts";
import { createScore } from "../../../src/web/music";

type SessionUser = { uid: string; email: string; providerData: never[]; getIdToken: () => Promise<string> };
const identity = (uid: string): SessionUser => ({
  uid, email: uid + "@example.test", providerData: [], getIdToken: async () => "controle",
});
beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.stubGlobal("location", { protocol: "http:", hostname: "127.0.0.1" });
  vi.stubGlobal("localStorage", { getItem: () => null, removeItem: vi.fn() });
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("Rede proibida neste controle."); }));
  for (const [key, value] of Object.entries({
    VITE_FIREBASE_PROJECT_ID: "demo-solano", VITE_FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:29099",
    VITE_FIREBASE_AUTH_DOMAIN: "localhost", VITE_FIREBASE_API_KEY: "demo", VITE_FIREBASE_APP_ID: "teste",
    VITE_API_URL: "http://127.0.0.1:18080", VITE_GOOGLE_DRIVE_CLIENT_ID: "",
  })) vi.stubEnv(key, value);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.doUnmock("firebase/app");
  vi.doUnmock("firebase/auth");
});

async function session() {
  const auth = { currentUser: null as SessionUser | null };
  let emit: (user: SessionUser | null) => void;
  const challenge = vi.fn(async () => ({ user: auth.currentUser }));
  vi.doMock("firebase/app", () => ({ initializeApp: () => ({}) }));
  vi.doMock("firebase/auth", () => ({
    GoogleAuthProvider: class { setCustomParameters() {} },
    initializeAuth: () => auth, connectAuthEmulator: vi.fn(),
    browserLocalPersistence: {}, browserPopupRedirectResolver: {}, inMemoryPersistence: {},
    onAuthStateChanged: (_: unknown, next: typeof emit) => { emit = next; return () => {}; },
    reauthenticateWithPopup: challenge, signOut: vi.fn(), setPersistence: vi.fn(), signInWithPopup: vi.fn(),
  }));
  const { Account, observe } = await import("../../../src/web/cloud/session");
  const { DraftStore } = await import("../../../src/web/drafts");
  let current: Account | null = null;
  let interrupted = false;
  const dispose = observe((next, pending) => { current = next; interrupted = pending; });
  function login(uid: string) {
    auth.currentUser = identity(uid);
    emit(auth.currentUser);
    return current!;
  }
  function expire() {
    auth.currentUser = null;
    emit(null);
    return interrupted;
  }
  return { login, expire, dispose, Store: DraftStore, challenge, Account, auth };
}

test("I05 · duas expirações antes de retomar a aba preservam só a fila da primeira conta em memória", async () => {
  const open = vi.spyOn(indexedDB, "open");
  const { login, expire, dispose } = await session();
  try {
    const a = login("A");
    await a.sync.edit(createScore("Rascunho reservado", "flute", 2));
    expect(expire()).toBe(true);
    const b = login("B");
    expect(await b.sync.store.list()).toEqual([]);
    expect(expire()).toBe(false);
    expect(await login("A").sync.store.list()).toHaveLength(1);
    expect(expire()).toBe(true);
    expect((await login("A").sync.store.list())[0]?.project.score.title).toBe("Rascunho reservado");
    expect(open).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  } finally { dispose(); }
});

test("I05 · rejeitar a sessão com fila de outra conta antes de expor ou enviar o rascunho", async () => {
  const { Account, Store, dispose } = await session();
  try {
    const previous = new Store("A", false);
    await previous.save("janela", createScore("Privada", "flute", 1), 0);
    const other = identity("B") as unknown as ConstructorParameters<typeof Account>[0];
    expect(() => new Account(other, false, previous)).toThrow(/sessão|conta/i);
    expect(fetch).not.toHaveBeenCalled();
  } finally { dispose(); }
});

test.each([false, true])("SM-28 · não iniciar o encerramento com uma fila pendente nesta conta, dano %s", async damaged => {
  const { Store, challenge, login, dispose } = await session();
  const persistent = new Store("A", true);
  const put = IDBObjectStore.prototype.put;
  if (damaged) vi.spyOn(IDBObjectStore.prototype, "put").mockImplementationOnce(function (
    this: IDBObjectStore, value,
  ) { return put.call(this, { ...value, project: { score: {} } }); });
  await persistent.save("anterior", createScore("Somente da primeira conta", "flute", 1), 0);
  const active = login("A");
  const close = vi.spyOn(active.api, "closeAccount").mockResolvedValue(undefined);
  try {
    await expect(active.closeAccount("ENCERRAR")).rejects.toThrow(damaged ? /danificado/i : /pendentes/i);
    expect(close).not.toHaveBeenCalled();
    expect(challenge).not.toHaveBeenCalled();
    expect(await active.sync.store.list()).toEqual([]);
    if (damaged) await expect(persistent.get("anterior")).rejects.toThrow();
    else expect((await persistent.get("anterior"))?.operation).toBeTruthy();
    const other = login("B");
    vi.spyOn(other.api, "closeAccount").mockResolvedValue(undefined);
    await expect(other.closeAccount("ENCERRAR")).resolves.toBeUndefined();
    if (damaged) await expect(persistent.get("anterior")).rejects.toThrow();
    else expect((await persistent.get("anterior"))?.operation).toBeTruthy();
  } finally { dispose(); }
});

test("SM-25 · contar registros inválidos sem revelar seu conteúdo ou o de outra conta", async () => {
  const { Store, dispose } = await session();
  const owner = new Store("A", true);
  const other = new Store("B", true);
  const put = IDBObjectStore.prototype.put;
  vi.spyOn(IDBObjectStore.prototype, "put").mockImplementationOnce(function (this: IDBObjectStore, value) {
    return put.call(this, { ...value, operation: { secret: "privado" } });
  });
  await owner.save("quebrada", createScore("Reservada", "voice", 1), 1);
  await owner.save("boa", createScore("Inteira", "voice", 1), 1);
  try {
    type StoreInventory = DraftStore & { inspect(): Promise<{ rows: unknown[]; damaged: number }> };
    const result = await (owner as StoreInventory).inspect();
    expect(result).toMatchObject({ damaged: 1, rows: [{ copyId: "boa" }] });
    expect(JSON.stringify(result)).not.toMatch(/privado|Reservada/);
    expect(await (other as StoreInventory).inspect()).toEqual({ rows: [], damaged: 0 });
  } finally { dispose(); }
});

test("SM-28 · uma edição feita durante a confirmação impede apagar a conta", async () => {
  const { Store, auth, login, dispose, challenge } = await session();
  const user = login("A");
  const drafts = new Store("A", true);
  const close = vi.spyOn(user.api, "closeAccount").mockResolvedValue(undefined);
  challenge.mockImplementationOnce(async () => {
    await drafts.save("outra-aba", createScore("Edição durante a confirmação", "flute", 1), 0);
    return { user: auth.currentUser };
  });
  try {
    await expect(user.closeAccount("ENCERRAR")).rejects.toThrow(/pendentes/i);
    expect(close).not.toHaveBeenCalled();
    expect((await drafts.get("outra-aba"))?.operation).toBeTruthy();
  } finally { dispose(); }
});

test("SM-28 · só a confirmação específica inclui um registro isolado no encerramento", async () => {
  const { Store, login, dispose } = await session();
  const owner = new Store("A", true);
  const put = IDBObjectStore.prototype.put;
  vi.spyOn(IDBObjectStore.prototype, "put").mockImplementationOnce(function (this: IDBObjectStore, value) {
    return put.call(this, { ...value, project: {} });
  });
  await owner.save("danificado", createScore("Registro reservado", "flute", 1), 1);
  const active = login("A");
  const close = vi.spyOn(active.api, "closeAccount").mockResolvedValue(undefined);
  try {
    await expect(active.closeAccount("ENCERRAR")).rejects.toThrow(/danificados/i);
    expect(close).not.toHaveBeenCalled();
    await active.closeAccount("ENCERRAR", true);
    expect(close).toHaveBeenCalledOnce();
    expect(await owner.inspect()).toEqual({ rows: [], damaged: 0 });
  } finally { dispose(); }
});
