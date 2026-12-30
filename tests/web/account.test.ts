import { expect, test, vi, afterEach } from "vitest";
import { CloudApi, ApiFailure, configFrom, patchSummary } from "../../src/web/cloud/client";
import { createScore } from "../../src/web/music";
import { checkpoints, saveCheckpoint, restoreCheckpoint } from "../../src/web/cloud/checkpoints";

afterEach(() => vi.unstubAllGlobals());

test("sem configuração usa apenas o dispositivo, sem credenciais em HTTP externo", () => {
  expect(configFrom({})).toBeNull();
  const valid = {
    VITE_FIREBASE_API_KEY: "public",
    VITE_FIREBASE_AUTH_DOMAIN: "projeto.firebaseapp.com",
    VITE_FIREBASE_APP_ID: "public-id",
    VITE_FIREBASE_PROJECT_ID: "projeto",
    VITE_API_URL: "https://api.example/",
  };
  expect(configFrom(valid)?.url).toBe("https://api.example");
  expect(configFrom({ ...valid, VITE_API_URL: "http://example.test" })).toBeNull();
  expect(configFrom({ ...valid, VITE_API_URL: "https://example.test?debug=1" })).toBeNull();
  expect(configFrom({ ...valid, VITE_FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099" })).toBeNull();
});

test("SM23 e SM24 autenticam a chamada e repetem a mesma operação após renovar a sessão", async () => {
  const project = createScore("Aula", "flute");
  const request = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockResolvedValueOnce(Response.json({ revision: 2, updated: 3 }));
  vi.stubGlobal("fetch", request);
  const token = vi.fn(async (force: boolean) => (force ? "renewed" : "current"));
  const client = new CloudApi("https://api.example", token);
  await expect(client.append({ project, base: 1, operationId: "op" })).resolves.toEqual({
    revision: 2,
    updated: 3,
  });
  const [url, opts] = request.mock.calls[0]!;
  expect(url).toBe("https://api.example/scores/" + project.score.id + "/revisions");
  expect(opts.headers.Authorization).toBe("Bearer current");
  expect(request.mock.calls[1]![1].headers.Authorization).toBe("Bearer renewed");
  expect(request.mock.calls[1]![1].body).toBe(opts.body);
  expect(JSON.parse(opts.body)).not.toHaveProperty("uid");
  expect(token).toHaveBeenCalledTimes(2);
});
test("uma resposta de outra sessão, uma base rejeitada e dados parciais não confirmam gravação", async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 409 }))
    .mockResolvedValueOnce(Response.json({}));
  vi.stubGlobal("fetch", request);
  const api = new CloudApi("https://api.example", async () => "token");
  const project = createScore("Coral", "voice");
  await expect(api.append({ project, base: 1, operationId: "op" })).rejects.toMatchObject({ status: 409 });
  await expect(api.list()).rejects.toThrow();
  api.dispose();
  await expect(api.list()).rejects.toThrow(ApiFailure);
  expect(request).toHaveBeenCalledTimes(2);
});
test("SM26 compara título, instrumento e compassos sem editar o original", () => {
  const a = createScore("Melodia", "violin", 4),
    b = structuredClone(a);
  b.score.title = "Nova";
  b.score.parts[0]!.measures[1]!.bar = "end";
  expect(patchSummary(a, b)).toContain("2");
  expect(patchSummary(a, b)).toMatch(/título/i);
  expect(a.score.title).toBe("Melodia");
});
test("SM27 um marco local continua íntegro ao recuperar uma cópia independente", async () => {
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => data.set(k, v),
  });
  const p = createScore("Obra", "flute");
  const mark = saveCheckpoint(p);
  p.score.title = "Editada";
  const copy = restoreCheckpoint(p.score.id, mark.id);
  expect(copy.score.id).not.toBe(p.score.id);
  expect(copy.score.title).toContain("Obra");
  expect(checkpoints(p.score.id)).toHaveLength(1);
  expect(checkpoints("outra")).toHaveLength(0);
});

for (const method of ["append", "restore", "restoreDrive"] as const) {
  const task = method === "restore" ? "SM-27" : method === "restoreDrive" ? "SM-33" : "SM-24";
  test.each([
    { revision: 3, updated: 16 },
    { revision: 5, updated: 16 },
    { revision: 4, updated: 16, restoredFrom: 2 },
    { revision: 4, updated: 16, restoredFrom: null },
    { revision: 4 },
  ])(task + " · " + method + " rejeita confirmação incompatível (%j)", async body => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(body)));
    const api = new CloudApi("https://api.example", async () => "token");
    const project = createScore("Obra da turma", "clarinet", 2);
    const request = method === "restore" ? api.restore(project.score.id, 1, 3, "repor")
      : api[method]({ project, base: 3, operationId: "gravar" });
    await expect(request).rejects.toMatchObject({ status: 502 });
  });
}

test("SM-27 · o cliente aceita a origem solicitada e o recibo anterior ao registro de origem", async () => {
  const summary = { revision: 4, updated: 16 };
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(Response.json({ ...summary, restoredFrom: 1 }))
    .mockResolvedValueOnce(Response.json(summary)));
  const api = new CloudApi("https://api.example", async () => "token");
  for (let attempt = 0; attempt < 2; attempt++)
    await expect(api.restore("obra", 1, 3, "repor")).resolves.toEqual(summary);
});
