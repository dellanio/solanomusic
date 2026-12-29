import { afterEach, expect, test, vi } from "vitest";
import { DriveClient } from "../../../src/web/drive";
import { createScore } from "../../../src/web/music";

vi.mock("../../../src/web/drive/picker", async importOriginal => ({
  ...await importOriginal<typeof import("../../../src/web/drive/picker")>(),
  selectFolder: async () => "sala",
}));

const email = "conta@example.test";
const identity = { user: { emailAddress: email } };
type Consent = { scope: string; callback(reply: unknown): void; error_callback(error: { type: string }): void };

function services() {
  vi.useFakeTimers();
  const requests: Consent[] = [];
  vi.stubGlobal("google", { accounts: { oauth2: {
    initTokenClient: (options: Consent) => ({ requestAccessToken() { requests.push(options); } }),
  } } });
  function accept(index: number) {
    const consent = requests[index]!;
    expect(consent.scope).toBe("https://www.googleapis.com/auth/drive.file");
    consent.callback({ access_token: "ensaio-" + index, expires_in: 3600, scope: consent.scope });
  }
  const http = vi.fn(async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/about")) return Response.json(identity);
    if (path.endsWith("/sala")) return Response.json({
      id: "sala", name: "Aulas", mimeType: "application/vnd.google-apps.folder",
      trashed: false, capabilities: { canAddChildren: true },
    });
    if (path.endsWith("/generateIds")) return Response.json({ ids: ["reserva"] });
    if (init.method === "POST") return new Response(null, { status: 401 });
    if (path.endsWith("/files")) return Response.json({ files: [] });
    throw new Error("Requisição inesperada");
  });
  vi.stubGlobal("fetch", http);
  const drive = new DriveClient("cliente", "usuario", email, { key: "ensaio", appId: "123" });
  return { drive, requests, accept, http };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("SM-29 · consentimento sem resposta libera nova tentativa e ignora o primeiro retorno", async () => {
  const { drive, accept, http } = services();
  const failure = vi.fn();
  const waiting = drive.connect().catch(failure);
  await vi.advanceTimersByTimeAsync(179_999);
  expect(failure).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(failure).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringMatching(/demorou.*tente novamente/i) }));
  await waiting;
  const retry = drive.connect();
  accept(0);
  await vi.advanceTimersByTimeAsync(0);
  expect(http).not.toHaveBeenCalled();
  expect(drive.connected).toBe(false);
  accept(1);
  await retry;
  expect(drive.connected).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
});

test.each(["cabeçalhos", "corpo"])("SM-29 · prazo de /about com atraso na leitura de %s", async stage => {
  const { drive, accept, http } = services();
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  http.mockImplementationOnce(async () => {
    if (stage === "cabeçalhos") await pending;
    const response = Response.json(identity);
    if (stage === "corpo") vi.spyOn(response, "json").mockImplementation(async () => {
      await pending;
      return identity;
    });
    return response;
  });
  const failure = vi.fn();
  const waiting = drive.connect().catch(failure);
  await vi.advanceTimersByTimeAsync(179_999);
  accept(0);
  await vi.advanceTimersByTimeAsync(24_999);
  expect(http.mock.calls[0]?.[0]).toContain("/about?");
  expect(failure).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(failure).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringMatching(/demorou.*tente novamente/i) }));
  expect(http.mock.calls[0]?.[1].signal?.aborted).toBe(true);
  await waiting;
  const retry = drive.connect();
  accept(1);
  await retry;
  release();
  await vi.advanceTimersByTimeAsync(0);
  await drive.list();
  expect(new Headers(http.mock.lastCall![1].headers).get("Authorization")).toBe("Bearer ensaio-1");
  expect(vi.getTimerCount()).toBe(0);
});

test("SM-29 · fechar o pop-up ou sair durante a autorização cancela a espera imediatamente", async () => {
  const { drive, requests, accept, http } = services();
  const first = drive.connect();
  requests[0]!.error_callback({ type: "popup_closed" });
  await expect(first).rejects.toThrow(/cancelada/i);
  expect(vi.getTimerCount()).toBe(0);
  const second = drive.connect();
  drive.disconnect();
  await expect(second).rejects.toThrow();
  accept(1);
  await vi.advanceTimersByTimeAsync(0);
  expect(http).not.toHaveBeenCalled();
  expect(drive.connected).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
});

test("SM-29 · encerrar a sessão durante /about impede reconexão tardia", async () => {
  const { drive, accept, http } = services();
  let reply!: (response: Response) => void;
  http.mockImplementationOnce(() => new Promise<Response>(resolve => { reply = resolve; }));
  const failure = vi.fn();
  void drive.connect().catch(failure);
  accept(0);
  await vi.advanceTimersByTimeAsync(0);
  expect(http.mock.calls[0]?.[0]).toContain("/about?");
  drive.disconnect();
  await vi.advanceTimersByTimeAsync(0);
  expect(failure).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
  reply(Response.json(identity));
  await vi.advanceTimersByTimeAsync(0);
  expect(drive.connected).toBe(false);
});

test("SM-29 · a espera após um 401 preserva o destino e o ID reservado da cópia", async () => {
  const { drive, accept, http } = services();
  const login = drive.connect();
  accept(0);
  await login;
  const folder = await drive.pickFolder();
  expect(folder?.id).toBe("sala");
  const score = createScore("Aula", "flute", 1);
  const send = () => drive.save(score, 1, "pedido");
  await expect(send()).rejects.toThrow(/expir/i);
  expect(drive.reserved("pedido")).toBe(true);
  const failure = vi.fn();
  void drive.connect().catch(failure);
  await vi.advanceTimersByTimeAsync(180_000);
  expect(failure).toHaveBeenCalledOnce();
  expect(drive.folder).toBe(folder);
  expect(drive.reserved("pedido")).toBe(true);
  const retry = drive.connect();
  accept(2);
  await retry;
  await expect(send()).rejects.toThrow(/expir/i);
  expect(http.mock.calls.filter(([url]) => url.includes("/generateIds"))).toHaveLength(1);
  const bodies = http.mock.calls.filter(([, init]) => init.method === "POST")
    .map(([, init]) => JSON.parse(String(init.body)));
  expect(bodies).toHaveLength(2);
  expect(bodies[0]).toMatchObject({ id: "reserva", parents: ["sala"] });
  expect(bodies[1]).toEqual(bodies[0]);
});

test.each(["lista", "pasta", "projeto"])("SM-31 · leitura de %s interrompida libera uma nova consulta", async kind => {
  const { drive, accept, http } = services();
  const login = drive.connect();
  accept(0);
  await login;
  http.mockImplementationOnce(async () => {
    const response = Response.json({});
    response.json = () => new Promise<never>(() => {});
    return response;
  });
  const failure = vi.fn();
  const pending = kind === "lista" ? drive.list() : kind === "pasta" ? drive.pickFolder() : drive.open("aula");
  void pending.catch(failure);
  await vi.advanceTimersByTimeAsync(0);
  const signal = http.mock.lastCall![1].signal;
  await vi.advanceTimersByTimeAsync(kind === "projeto" ? 180_000 : 25_000);
  expect(failure).toHaveBeenCalledOnce();
  expect(failure.mock.calls[0]?.[0].message).toMatch(/demorou.*novamente/i);
  expect(signal?.aborted).toBe(true);
  expect(drive.folder).toBeNull();
  await expect(drive.list()).resolves.toEqual([]);
  expect(vi.getTimerCount()).toBe(0);
});
