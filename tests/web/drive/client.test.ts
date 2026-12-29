import { afterEach, expect, test, vi } from "vitest";
import { parseProject } from "../../../src/core/archive";
import { DriveClient, DriveChangedError } from "../../../src/web/drive";
import fixture from "../../fixtures/ensemble.json";

const project = parseProject(fixture);
const email = "professora@example.test";
const scope = "https://www.googleapis.com/auth/drive.file";
const client = () => new DriveClient("web-client", "google-subject", email);
const token = "simulado-apenas-em-memoria";
type GoogleConfig = {
  scope: string;
  login_hint: string;
  include_granted_scopes: boolean;
  callback: (reply: Record<string, string | number>) => void;
};
type Entry = {
  id: string;
  name: string;
  version: string;
  size: string;
  appProperties: Record<string, string>;
  mimeType: string;
  trashed?: boolean;
};

// Somente as interfaces externas são substituídas. Arquivo, revisão, protocolo de
// envio e leitura passam pelos mesmos métodos usados pelo editor.
function services() {
  const requests: Request[] = [];
  const grants: GoogleConfig[] = [];
  const files = new Map<string, { file: Entry; bytes: ArrayBuffer }>();
  const options = {
    email,
    denied: false,
    loseResponse: false,
    hideList: false,
    incomplete: false,
    sessionOrigin: "https://www.googleapis.com",
    paging: false,
    quota: false,
  };
  let draft: Entry;
  let allocated = 0;
  vi.stubGlobal("google", {
    accounts: {
      oauth2: {
        initTokenClient: (config: GoogleConfig) => ({
          requestAccessToken() {
            grants.push(config);
            config.callback(
              options.denied
                ? { error: "access_denied" }
                : { access_token: token, expires_in: "3600", scope },
            );
          },
        }),
      },
    },
  });
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    requests.push(request);
    expect(request.headers.get("authorization")).toBe("Bearer " + token);
    const { pathname, searchParams: q } = new URL(request.url);
    if (pathname.endsWith("/about")) return Response.json({ user: { emailAddress: options.email } });
    if (pathname.endsWith("/generateIds")) return Response.json({ ids: ["drive-" + ++allocated] });
    if (request.method === "POST" && q.get("uploadType") === "resumable") {
      draft = (await request.json()) as Entry;
      if (files.has(draft.id)) return new Response(null, { status: 409 });
      if (options.quota)
        return Response.json({ error: { errors: [{ reason: "storageQuotaExceeded" }] } }, { status: 403 });
      return new Response(null, {
        headers: {
          Location: options.sessionOrigin + "/upload/drive/v3/files?uploadType=resumable&upload_id=abc",
        },
      });
    }
    if (request.method === "PUT" && q.get("upload_id") === "abc") {
      const bytes = await request.arrayBuffer();
      const file = { ...draft, version: "1", size: String(bytes.byteLength) };
      files.set(file.id, { file, bytes });
      if (options.loseResponse) return new Response(null, { status: 401 });
      return Response.json(file);
    }
    if (pathname.endsWith("/files")) {
      if (options.paging && !q.has("pageToken")) return Response.json({ files: [], nextPageToken: "next" });
      const candidates = [...files.values()].map((x) => x.file).filter((x) => !x.trashed);
      return Response.json({
        files: options.hideList && !q.get('q')?.includes("'root' in parents") ? [] : candidates,
        incompleteSearch: options.incomplete,
      });
    }
    const entry = files.get(pathname.split("/").at(-1)!);
    if (!entry) return new Response(null, { status: 404 });
    return q.get("alt") === "media" ? new Response(entry.bytes) : Response.json(entry.file);
  });
  return { requests, grants, files, options };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("29 · abrir o editor não pede Drive. Negar, reconectar e sair isolam a permissão", async () => {
  const { requests, grants, options } = services();
  const drive = client();
  await expect(drive.list()).rejects.toThrow(/conect/i);
  expect(grants).toHaveLength(0);
  options.denied = true;
  await expect(drive.connect()).rejects.toThrow(/cancel|negad/i);
  expect(requests).toHaveLength(0);
  options.denied = false;
  await drive.connect();
  expect(grants[1]).toMatchObject({ scope, login_hint: "google-subject", include_granted_scopes: false });
  expect(drive.connected).toBe(true);
  expect(JSON.stringify(drive)).not.toContain(token);
  drive.disconnect();
  await expect(drive.open("one")).rejects.toThrow(/conect/i);
  expect(requests).toHaveLength(1);
});

test("29 · recusa a identidade divergente antes de consultar arquivos", async () => {
  const { requests, options } = services();
  options.email = "outra@example.test";
  const drive = client();
  await expect(drive.connect()).rejects.toThrow(/conta/i);
  expect(drive.connected).toBe(false);
  expect(requests).toHaveLength(1);
});

test("30–31 · salva binário editável, sem dados de login, e abre em outro cliente", async () => {
  const { files, requests, options } = services();
  const drive = client();
  await drive.connect();
  const item = await drive.save(project, 18, "op-1");
  expect(item).toMatchObject({ scoreId: "ensemble", revision: 18, requestId: "op-1", version: "1" });
  expect(item.name).toMatch(/Ensaio de conjunto.*18\.solano$/);
  const file = files.get(item.id)!;
  expect(Array.from(new Uint8Array(file.bytes.slice(0, 2)))).toEqual([80, 75]);
  for (const sensitive of [email, token, "google-subject"]) {
    expect(new TextDecoder().decode(file.bytes)).not.toContain(sensitive);
    expect(JSON.stringify(file.file)).not.toContain(sensitive);
    expect(requests.some((r) => r.url.includes(sensitive))).toBe(false);
  }
  const other = client();
  options.paging = true;
  await other.connect();
  expect(await other.list()).toEqual([item]);
  expect(await other.open(item.id)).toEqual(project);
  file.bytes = new ArrayBuffer(1);
  await expect(other.open(item.id)).rejects.toThrow();
});

test.each([true, false])(
  "32 · envio aceito sem confirmação e reautorização, busca visível %s",
  async (visible) => {
    const { files, options, requests } = services();
    const drive = client();
    await drive.connect();
    options.loseResponse = true;
    await expect(drive.save(project, 18, "op-2")).rejects.toThrow(/novamente|expir/i);
    expect(drive.connected).toBe(false);
    options.loseResponse = false;
    options.hideList = !visible;
    await drive.connect();
    const retry = await drive.save(project, 18, "op-2");
    expect(retry.id).toBe("drive-1");
    expect(files.size).toBe(1);
    expect(requests.filter((r) => r.method === "PUT")).toHaveLength(1);
  },
);

test("32 · dois cliques simultâneos não criam duas cópias, e a operação não serve para outra revisão", async () => {
  const { files } = services();
  const drive = client();
  await drive.connect();
  const copy = () => drive.save(project, 18, "op-3");
  const [one, two] = await Promise.all([copy(), copy()]);
  expect(one).toEqual(two);
  await expect(drive.save(project, 19, "op-3")).rejects.toThrow();
  expect(files.size).toBe(1);
});

test("33 · edição externa exige outro pedido, preserva a primeira cópia", async () => {
  const { files, requests } = services();
  const drive = client();
  await drive.connect();
  const first = await drive.save(project, 18, "op-4");
  files.get(first.id)!.file.version = "2";
  await expect(drive.save(project, 19, "op-5", first)).rejects.toBeInstanceOf(DriveChangedError);
  expect(files.size).toBe(1);
  const second = await drive.save(project, 19, "op-6");
  expect(second.id).not.toBe(first.id);
  expect(files.get(first.id)!.file.version).toBe("2");
  expect(requests.some((r) => ["PATCH", "DELETE"].includes(r.method))).toBe(false);
});

test("não envia token para outra origem nem envia em caso de busca incompleta", async () => {
  const { requests, options } = services();
  const drive = client();
  await drive.connect();
  options.incomplete = true;
  await expect(drive.save(project, 18, "op-7")).rejects.toThrow();
  expect(requests.some((r) => r.method === "POST")).toBe(false);
  options.incomplete = false;
  options.sessionOrigin = "https://invalid.example.test";
  await expect(drive.save(project, 18, "op-7")).rejects.toThrow();
  expect(requests.some((r) => r.url.startsWith(options.sessionOrigin))).toBe(false);
});

test("expirar a sessão não abre outra janela sem gesto nem consulta os arquivos", async () => {
  vi.useFakeTimers();
  const { requests, grants } = services();
  const drive = client();
  await drive.connect();
  vi.advanceTimersByTime(3600000);
  expect(drive.connected).toBe(false);
  await expect(drive.list()).rejects.toThrow(/expir/i);
  expect(grants).toHaveLength(1);
  expect(requests).toHaveLength(1);
});

test("o provedor de identidade não pode reconectar uma sessão encerrada", async () => {
  const { requests } = services();
  const drive = client();
  const connecting = drive.connect();
  drive.disconnect();
  await expect(connecting).rejects.toThrow();
  expect(drive.connected).toBe(false);
  expect(requests).toHaveLength(0);
});

test("diferencia falta de espaço de perda de autorização e preserva a revisão local", async () => {
  const { files, options } = services();
  const drive = client();
  await drive.connect();
  options.quota = true;
  const original = structuredClone(project);
  await expect(drive.save(project, 18, "op-quota")).rejects.toThrow(/espaço/i);
  expect(files.size).toBe(0);
  expect(drive.connected).toBe(true);
  expect(project).toEqual(original);
});

test("uma busca que reencontra um projeto alterado depois de falha de rede não confirma uma cópia íntegra", async () => {
  const { files, options } = services();
  const drive = client();
  await drive.connect();
  options.loseResponse = true;
  await expect(drive.save(project, 18, "op-lost")).rejects.toThrow(/expir/i);
  const stored = files.get("drive-1")!;
  Object.assign(stored.file, { version: "2", sha256Checksum: "0".repeat(64) });
  const second = client();
  await second.connect();
  await expect(second.save(project, 18, "op-lost")).rejects.toBeInstanceOf(DriveChangedError);
  expect(files.size).toBe(1);
});

test("anexar uma revisão usa o projeto enviado mesmo quando há edições durante a transferência", async () => {
  const { files } = services();
  const draft = structuredClone(project);
  draft.score.id = "s".repeat(128);
  const before = structuredClone(draft);
  const drive = client();
  await drive.connect();
  const saving = drive.save(draft, 18, "op-long");
  draft.score.title = "Outra revisão";
  const item = await saving;
  const entry = files.get(item.id)!;
  for (const [name, value] of Object.entries(entry.file.appProperties)) {
    expect(new TextEncoder().encode(name + value).length).toBeLessThanOrEqual(124);
  }
  expect(item.scoreId).toBe(before.score.id);
  expect(await drive.open(item.id)).toEqual(before);
});
