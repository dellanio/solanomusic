import { afterEach, expect, test, vi } from "vitest";
import type { User } from "firebase/auth";
import { createScore } from "../../../src/web/music";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.doUnmock("firebase/app");
  vi.doUnmock("firebase/auth");
});

async function account() {
  vi.resetModules();
  vi.stubGlobal("location", { protocol: "http:", hostname: "127.0.0.1" });
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("Rede desativada."); }));
  for (const [key, value] of Object.entries({
    VITE_FIREBASE_PROJECT_ID: "demo-solano", VITE_FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:39099",
    VITE_FIREBASE_AUTH_DOMAIN: "localhost", VITE_FIREBASE_API_KEY: "demo", VITE_FIREBASE_APP_ID: "teste",
    VITE_API_URL: "http://127.0.0.1:38080", VITE_GOOGLE_DRIVE_CLIENT_ID: "cliente-de-controle",
  })) vi.stubEnv(key, value);
  const auth = { currentUser: {
    uid: "primeira", providerData: [{ providerId: "google.com", uid: "google-controle", email: "a@example.test" }],
  } };
  vi.doMock("firebase/app", () => ({ initializeApp: () => ({}) }));
  vi.doMock("firebase/auth", () => ({
    initializeAuth: () => auth, connectAuthEmulator: vi.fn(), browserLocalPersistence: {},
    browserPopupRedirectResolver: {}, inMemoryPersistence: {},
  }));
  const { Account } = await import("../../../src/web/cloud/session");
  const active = new Account(auth.currentUser as unknown as User, false);
  const save = vi.spyOn(active.drive!, "save").mockImplementation(async (p, revision, requestId) => ({
    id: "arquivo", version: "1", scoreId: p.score.id, revision, requestId, name: "Controle",
  }));
  const first = createScore("Mesmo título", "flute", 1);
  const second = createScore("Mesmo título", "flute", 1);
  await active.sync.attach({ project: first, revision: 18, updated: 1 });
  return { active, auth, save, first, second };
}

test("SM-30 · a revisão precisa estar confirmada para a obra a enviar, mesmo que os títulos coincidam", async () => {
  const { active, first, second, save } = await account();
  await expect(active.saveDrive(second)).rejects.toThrow(/revisão/i);
  expect(save).not.toHaveBeenCalled();
  await active.saveDrive(first);
  expect(save).toHaveBeenCalledTimes(1);
  expect(active.lastDrive(first.score.id)?.revision).toBe(18);
  expect(active.lastDrive(second.score.id)).toBeUndefined();
  expect(fetch).not.toHaveBeenCalled();
  active.dispose();
});

test("SM-29 · troca do UID antes ou durante o envio impede registrar confirmação na outra sessão", async () => {
  const { active, auth, first, save } = await account();
  save.mockImplementationOnce(async (p, revision, requestId) => {
    auth.currentUser.uid = "outra";
    return { id: "resposta", version: "1", scoreId: p.score.id, revision, requestId, name: "Controle" };
  });
  await expect(active.saveDrive(first)).rejects.toMatchObject({ status: 401 });
  await expect(active.saveDrive(first)).rejects.toMatchObject({ status: 401 });
  expect(save).toHaveBeenCalledTimes(1);
  expect(active.lastDrive(first.score.id)).toBeUndefined();
  expect(fetch).not.toHaveBeenCalled();
  active.dispose();
});

test("SM-31 · a ação de salvar só oferece a revisão da obra ativa", async () => {
  const { active, first, second, save } = await account();
  expect(active.drivePlan(second, 18)).toBeUndefined();
  expect(active.drivePlan(first, 17)).toBeUndefined();
  expect(active.drivePlan(first, 18)?.name).toContain("r18.solano");
  await active.sync.attach({ project: second, revision: 18, updated: 2 });
  expect(active.drivePlan(first, 18)).toBeUndefined();
  await expect(active.saveDrive(first)).rejects.toThrow(/revisão/i);
  await active.saveDrive(second);
  expect(save).toHaveBeenCalledTimes(1);
  expect(active.lastDrive(second.score.id)?.revision).toBe(18);
  expect(active.lastDrive(first.score.id)).toBeUndefined();
  active.sync.detach(second.score.id);
  expect(active.drivePlan(second, 18)).toBeUndefined();
  expect(fetch).not.toHaveBeenCalled();
  active.dispose();
});
