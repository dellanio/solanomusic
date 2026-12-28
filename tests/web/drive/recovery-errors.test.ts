import { afterEach, expect, test, vi } from "vitest";
import { writeProject } from "../../../src/core/archive";
import { DriveChangedError, DriveClient } from "../../../src/web/drive";
import { createScore } from "../../../src/web/music";

afterEach(() => vi.unstubAllGlobals());

async function local(reply: (url: URL) => Response) {
  const email = "teste@example.test";
  let grants = 0;
  vi.stubGlobal("google", { accounts: { oauth2: {
    initTokenClient(options: { scope: string; callback(value: object): void }) {
      return { requestAccessToken() {
        grants++;
        options.callback({ scope: options.scope, access_token: "efemero", expires_in: 600 });
      } };
    },
  } } });
  vi.stubGlobal("fetch", async (address: string) => {
    const url = new URL(address);
    if (url.pathname.endsWith("/about")) return Response.json({ user: { emailAddress: email } });
    return reply(url);
  });
  const drive = new DriveClient("local", "pessoa", email);
  await drive.connect();
  return { drive, count: () => grants };
}

test.each([
  { status: 403, reasons: ["indeterminado", "storageQuotaExceeded"], message: /sem espaço/i, active: true },
  { status: 403, reasons: ["insufficientFilePermissions"], message: /permissão.*arquivo/i, active: true },
  { status: 403, reasons: ["insufficientPermissions"], message: /conecte novamente/i, active: false },
  { status: 403, reasons: ["indeterminado", "userRateLimitExceeded"], message: /ocupado/i, active: true },
  { status: 401, reasons: [], message: /conecte novamente/i, active: false },
  { status: 404, reasons: [], message: /removido/i, active: true },
  { status: 429, reasons: [], message: /ocupado/i, active: true },
  { status: 503, reasons: [], message: /temporariamente/i, active: true },
])("SM-32 · distinguir o bloqueio $status e $reasons sem autorização implícita", async row => {
  const { drive, count } = await local(() => Response.json({
    error: { message: "Mensagem privada do provedor", errors: row.reasons.map(reason => ({ reason })) },
  }, { status: row.status }));
  await expect(drive.open("controle")).rejects.toThrow(row.message);
  expect(drive.connected).toBe(row.active);
  expect(count()).toBe(1);
  if (!row.active) {
    await expect(drive.list()).rejects.toThrow(/conecte/i);
    expect(count()).toBe(1);
    await drive.connect();
    expect(count()).toBe(2);
  }
});

test("SM-32 · uma permissão de escopo perdida também pode vir nos detalhes", async () => {
  const { drive } = await local(() => Response.json({
    error: { details: [{ reason: "ACCESS_TOKEN_SCOPE_INSUFFICIENT" }] },
  }, { status: 403 }));
  await expect(drive.list()).rejects.toThrow(/conecte novamente/i);
  expect(drive.connected).toBe(false);
});

test("SM-33 · o arquivo recebido na abertura confere com o resumo da versão lida no Drive", async () => {
  const project = createScore("Estudo", "flute", 1);
  const bytes = await writeProject(project);
  const data = {
    id: "pauta", name: "Estudo.solano", version: "12", size: bytes.byteLength,
    mimeType: "application/octet-stream", sha256Checksum: "0".repeat(64),
    appProperties: { solano: "1", scoreId: project.score.id, revision: "4", requestId: "req", checksum: "a".repeat(64) },
  };
  const { drive } = await local(url => url.searchParams.has("alt")
    ? new Response(new Uint8Array(bytes)) : Response.json(data));
  await expect(drive.open("pauta")).rejects.toBeInstanceOf(DriveChangedError);
  const sum = new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(bytes)));
  data.sha256Checksum = Array.from(sum, b => b.toString(16).padStart(2, "0")).join("");
  expect(await drive.open("pauta")).toEqual(project);
  data.appProperties.scoreId = "outra";
  await expect(drive.open("pauta")).rejects.toBeInstanceOf(DriveChangedError);
});
