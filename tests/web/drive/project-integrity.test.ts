import { afterEach, expect, test, vi } from "vitest";
import { readProject, writeProject } from "../../../src/core/archive";
import { DriveChangedError, DriveClient } from "../../../src/web/drive";
import { createScore } from "../../../src/web/music";

type Metadata = {
  id: string; name: string; appProperties: { checksum: string; requestId: string };
  size: string; version: string; sha256Checksum?: string;
};
async function digest(bytes: Uint8Array) {
  const sum = new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(bytes)));
  return Array.from(sum, b => b.toString(16).padStart(2, "0")).join("");
}

// O serviço só existe em memória. A resposta ao primeiro envio se perde após
// a gravação. A cópia pode mudar antes da autorização da segunda tentativa.
async function interrupted() {
  const source = createScore("Edição A", "voice", 1);
  const changed = structuredClone(source);
  changed.score.title = "Edição B";
  const original = await writeProject(source);
  const external = await writeProject(changed);
  expect(original.length).toBe(external.length);
  const control = {
    hidden: false, reads: 0, writes: 0, shared: false, replaceDuringRead: false, upload: new Uint8Array(),
    media: new Uint8Array(original), metadata: null as Metadata | null,
    alternate: null as Metadata | null, expireAlternate: false,
  };
  const identity = "pessoa@example.test";
  const client = () => new DriveClient("controle", "id-local", identity);
  vi.stubGlobal("google", { accounts: { oauth2: {
    initTokenClient: (options: { scope: string; callback(value: object): void }) => ({
      requestAccessToken() {
        options.callback({ scope: options.scope, access_token: "controle", expires_in: 600 });
      },
    }),
  } } });
  let pending: Metadata;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const r = new Request(url, init);
    const { pathname, searchParams } = new URL(url);
    if (pathname.endsWith("/about")) return Response.json({ user: { emailAddress: identity } });
    if (pathname.endsWith("/generateIds")) return Response.json({ ids: [control.metadata ? "copia-2" : "copia-1"] });
    if (r.method === "POST") {
      pending = await r.json() as Metadata;
      if (control.metadata?.id === pending.id || control.alternate?.id === pending.id)
        return new Response(null, { status: 409 });
      return new Response(null, { headers: {
        Location: "https://www.googleapis.com/upload/drive/v3/files?upload_id=local",
      } });
    }
    if (r.method === "PUT") {
      control.writes++;
      const bytes = new Uint8Array(await r.arrayBuffer());
      if (control.metadata) {
        control.alternate = {
          ...pending, version: "1", size: String(bytes.length), sha256Checksum: await digest(bytes),
        };
        return control.expireAlternate ? new Response(null, { status: 401 }) : Response.json(control.alternate);
      }
      control.upload = bytes;
      control.metadata = { ...pending, version: "1", size: String(control.upload.length) };
      return new Response(null, { status: 401 });
    }
    if (pathname.endsWith("/files")) {
      const root = searchParams.get("q")?.includes("'root' in parents");
      return Response.json({ files: control.hidden && !root ? [] : [control.metadata, control.alternate].filter(Boolean) });
    }
    if (searchParams.get("alt") === "media") {
      control.reads++;
      if (control.shared && searchParams.get("supportsAllDrives") !== "true")
        return new Response(null, { status: 404 });
      if (control.replaceDuringRead) {
        control.metadata!.version = "2";
        control.media = new Uint8Array(external);
      }
      return new Response(control.media);
    }
    return Response.json(pathname.endsWith("/copia-2") ? control.alternate : control.metadata);
  });
  const drive = client();
  await drive.connect();
  await expect(drive.save(source, 4, "pedido")).rejects.toThrow(/expirou/);
  expect(control.upload).toEqual(new Uint8Array(original));
  await drive.connect();
  const retry = () => drive.save(source, 4, "pedido");
  return { drive, client, source, changed, external, original, control, retry };
}

afterEach(() => { vi.unstubAllGlobals(); });

test.each([true, false])("I04 substituição de mesmo tamanho sem resumo do provedor, busca oculta %s", async hidden => {
  const { drive, source, changed, external, original, control, retry } = await interrupted();
  control.hidden = hidden;
  control.media = new Uint8Array(external);
  control.metadata!.version = "2";
  await expect(retry()).rejects.toBeInstanceOf(DriveChangedError);
  expect(control.reads).toBe(1);
  expect(control.writes).toBe(1);
  expect(await drive.open("copia-1")).toEqual(changed);
  expect(await readProject(original)).toEqual({ status: "ok", project: source });
  expect(await readProject(control.upload)).toEqual({ status: "ok", project: source });
  expect(control.media).toEqual(new Uint8Array(external));
});

test("I04 conferir o pedido com o arquivo local mesmo se os dois resumos remotos coincidirem", async () => {
  const { client, source, external, control } = await interrupted();
  control.media = new Uint8Array(external);
  control.metadata!.sha256Checksum = await digest(external);
  control.metadata!.appProperties.checksum = await digest(external);
  const second = client();
  await second.connect();
  await expect(second.save(source, 4, "pedido")).rejects.toBeInstanceOf(DriveChangedError);
  expect(control.writes).toBe(1);
  expect(control.reads).toBe(0);
});

test("I04 uma reserva conhecida não pode confirmar um segundo identificador", async () => {
  const { control, retry } = await interrupted();
  control.metadata!.id = "copia-2";
  await expect(retry()).rejects.toBeInstanceOf(DriveChangedError);
  expect(control.writes).toBe(1);
});

test("I04 confirmar por leitura limitada quando o serviço não fornece resumo", async () => {
  const { control, retry } = await interrupted();
  await expect(retry()).resolves.toMatchObject({ id: "copia-1", revision: 4 });
  expect(control.reads).toBe(1);
  expect(control.writes).toBe(1);
});

test("I04 o mesmo pedido não aceita outro conteúdo da mesma revisão", async () => {
  const { drive, changed, control, retry } = await interrupted();
  await expect(drive.save(changed, 4, "pedido")).rejects.toBeInstanceOf(DriveChangedError);
  await expect(retry()).resolves.toMatchObject({ id: "copia-1", revision: 4 });
  expect(control.writes).toBe(1);
});

test("SM-33 após alteração externa uma nova cópia da mesma revisão recebe outro nome", async () => {
  const { drive, source, external, control, retry } = await interrupted();
  control.media = new Uint8Array(external);
  control.metadata!.version = "2";
  await expect(retry()).rejects.toBeInstanceOf(DriveChangedError);
  const alternate = await drive.save(source, 4, "segundo-pedido");
  expect(alternate.id).not.toBe(control.metadata!.id);
  expect(alternate.name).not.toBe(control.metadata!.name);
  expect(alternate.name).toMatch(/Edição A.*r4\.solano$/);
  expect(control.media).toEqual(new Uint8Array(external));
  expect(control.writes).toBe(2);
});

test.each([true, false])("I04 a nova cópia perde o recibo e a edição externa permanece, busca oculta %s", async hidden => {
  const { drive, source, external, control, retry } = await interrupted();
  const first = await retry();
  control.media = new Uint8Array(external);
  control.metadata!.version = "2";
  await expect(drive.save(source, 4, "pedido", first)).rejects.toBeInstanceOf(DriveChangedError);
  control.expireAlternate = true;
  await expect(drive.save(source, 4, "pedido-novo")).rejects.toThrow(/expirou/);
  await drive.connect();
  control.hidden = hidden;
  await expect(drive.save(source, 4, "pedido-novo", first)).resolves.toMatchObject({
    id: "copia-2", requestId: "pedido-novo", name: control.alternate!.name,
  });
  expect(control.media).toEqual(new Uint8Array(external));
  expect(control.writes).toBe(2);
});

test("SM-31/32 · reabrir a cópia e recuperar o recibo em drive compartilhado sem outro envio", async () => {
  const { drive, source, control, retry } = await interrupted();
  control.shared = true;
  expect(await drive.open("copia-1")).toEqual(source);
  expect(await retry()).toMatchObject({ id:"copia-1", version:"1" });
  expect(control.reads).toBe(2);
  expect(control.writes).toBe(1);
});

test("SM-33 · ao trocar a versão entre metadados e bytes, a abertura exige nova seleção", async () => {
  const { drive, changed, control } = await interrupted();
  const [selected] = await drive.list();
  control.replaceDuringRead = true;
  await expect(drive.open(selected!)).rejects.toBeInstanceOf(DriveChangedError);
  control.replaceDuringRead = false;
  expect(await drive.open((await drive.list())[0]!)).toEqual(changed);
  expect(control.writes).toBe(1);
});
