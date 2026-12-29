import { afterEach, expect, test, vi } from "vitest";
import { PDFDocument } from "pdf-lib";
import { zipSync } from "fflate";
import { parseProject } from "../../../src/core/archive";
import { midiBytes } from "../../../src/core/play/midi";
import { renderMp3 } from "../../../src/workers/audio/encode";
import { writeXml } from "../../../src/workers/export/xml";
import { freezeExport, renderArtifact } from "../../../src/workers/export/artifact";
import { concert } from "../../workers/export/midi-fixture";
import { DriveChangedError, DriveClient } from "../../../src/web/drive";
import ensemble from "../../fixtures/ensemble.json";

const p = parseProject(ensemble);
const email = "musica@example.test";
const scope = "https://www.googleapis.com/auth/drive.file";
const create = () => new DriveClient("cliente", "conta-1", email);
const output = {
  requestId: "saida-1", scoreId: p.score.id, revision: 18,
  name: "Ensaio · conjunto · r18.mid", mime: "audio/midi", bytes: midiBytes(p),
};

type Entry = {
  id: string; name: string; mimeType: string; appProperties: Record<string, string>;
  size: string; version: string; sha256Checksum?: string;
};
type Consent = {
  scope: string; login_hint: string; include_granted_scopes: boolean;
  callback: (value: Record<string, string | number>) => void;
};

async function digest(bytes: Uint8Array) {
  const data = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return Array.from(new Uint8Array(data), b => b.toString(16).padStart(2, "0")).join("");
}

// Google simulado só nas fronteiras de OAuth e HTTP. São os próprios bytes dos exportadores.
function service() {
  const consent: Consent[] = [];
  const requests: Request[] = [];
  const files = new Map<string, { entry: Entry; data: Uint8Array<ArrayBuffer> }>();
  const state = { email, deny: false, expire: false, hidden: false, incomplete: false, corrupt: false, shared: false, moveDuringRead: false };
  const drafts = new Map<string, Entry>();
  let sequence = 0;
  vi.stubGlobal("google", { accounts: { oauth2: { initTokenClient: (config: Consent) => ({
    requestAccessToken() {
      consent.push(config);
      config.callback(state.deny ? { error: "access_denied" } : {
        scope, access_token: "token-" + consent.length, expires_in: 3600,
      });
    },
  }) } } });
  vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
    const request = new Request(url, options);
    requests.push(request);
    const { pathname, searchParams } = new URL(url);
    if (pathname.endsWith("/about")) return Response.json({ user: { emailAddress: state.email } });
    if (pathname.endsWith("/generateIds")) return Response.json({ ids: ["drive-" + ++sequence] });
    if (request.method === "POST") {
      const entry = await request.json() as Entry;
      if (files.has(entry.id)) return new Response(null, { status: 409 });
      drafts.set(entry.id, entry);
      const location = "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=" + entry.id;
      return new Response(null, { headers: { Location: location } });
    }
    if (request.method === "PUT") {
      const id = searchParams.get("upload_id")!;
      const data = new Uint8Array(await request.arrayBuffer());
      const entry = {
        ...drafts.get(id)!, size: String(data.length), version: "1",
        sha256Checksum: state.corrupt ? "0".repeat(64) : await digest(data),
      };
      files.set(id, { entry, data });
      if (state.expire) return new Response(null, { status: 401 });
      return Response.json(entry);
    }
    if (pathname.endsWith("/files")) {
      const query = searchParams.get("q") ?? "";
      const required = [...query.matchAll(/key='([^']+)' and value='([^']+)'/g)];
      const list = [...files.values()].map(item => item.entry)
        .filter(entry => required.every(match => entry.appProperties[match[1]!] === match[2]));
      return Response.json({ files: state.hidden && !query.includes("'root' in parents") ? [] : list, incompleteSearch: state.incomplete });
    }
    const item = files.get(pathname.split("/").at(-1)!);
    if (!item) return new Response(null, { status: 404 });
    if (searchParams.has("alt")) {
      if (state.shared && searchParams.get("supportsAllDrives") !== "true")
        return new Response(null, { status: 404 });
      if (state.moveDuringRead) item.entry.version = "2";
      return new Response(item.data);
    }
    return Response.json(item.entry);
  });
  return { consent, requests, files, state };
}

afterEach(() => { vi.unstubAllGlobals(); });

test("I04: só envia após consentimento drive.file da mesma conta, sem converter em .solano", async () => {
  const { state, files, consent, requests } = service();
  const drive = create();
  await expect(drive.saveArtifact(output)).rejects.toThrow(/conect/i);
  expect(consent).toHaveLength(0);
  state.deny = true;
  await expect(drive.connect()).rejects.toThrow(/cancel/i);
  state.deny = false;
  state.email = "outra@example.test";
  await expect(drive.connect()).rejects.toThrow(/conta/i);
  expect(files.size).toBe(0);
  state.email = email;
  await drive.connect();
  expect(consent.at(-1)).toMatchObject({ scope, login_hint: "conta-1", include_granted_scopes: false });
  const item = await drive.saveArtifact(output);
  expect(item).toMatchObject({ name: output.name, revision: 18, scoreId: p.score.id });
  const file = files.get(item.id)!;
  expect(file.data).toEqual(output.bytes);
  expect(file.entry.appProperties.checksum).toBe(await digest(output.bytes));
  expect(requests.at(-1)!.headers.get("Authorization")).toBe("Bearer token-3");
  expect(await drive.list()).toEqual([]);
  const native = await drive.save(p, 18, output.requestId);
  expect(await drive.list()).toEqual([native]);
  expect(files.size).toBe(2);
});

test.each([true, false])("401 após o PUT, sem duplicar mesmo com resultado de busca visível %s", async visible => {
  const { state, requests, files, consent } = service();
  const drive = create();
  await drive.connect();
  state.expire = true;
  const local = output.bytes.slice();
  await expect(drive.saveArtifact(output)).rejects.toThrow(/expir/i);
  expect(drive.connected).toBe(false);
  expect(consent).toHaveLength(1);
  expect(output.bytes).toEqual(local);
  state.expire = false;
  state.hidden = !visible;
  await drive.connect();
  const item = await drive.saveArtifact(output);
  expect(item).toMatchObject({ id: "drive-1", name: output.name });
  expect(files.size).toBe(1);
  expect(requests.filter(r => r.method === "PUT")).toHaveLength(1);
  expect(requests.filter(r => r.url.includes("generateIds"))).toHaveLength(1);
  expect(requests.at(-1)!.headers.get("Authorization")).toBe("Bearer token-2");
});

test("duplicatas se unem, mas reaproveitar o pedido com outro conteúdo é recusado", async () => {
  const { requests, files } = service();
  const drive = create();
  await drive.connect();
  const [a, b] = await Promise.all([drive.saveArtifact(output), drive.saveArtifact(output)]);
  expect(a).toEqual(b);
  const changed = { ...output, bytes: output.bytes.slice(0, -1) };
  await expect(drive.saveArtifact(changed)).rejects.toThrow();
  const another = create();
  await another.connect();
  await expect(another.saveArtifact(changed)).rejects.toThrow();
  await expect(another.saveArtifact({ ...output, name: "Outro · r18.mid" })).rejects.toThrow();
  expect(files.size).toBe(1);
  expect(requests.filter(r => r.method === "PUT")).toHaveLength(1);
});

test("confirma o checksum calculado pelo Drive, inclusive quando só há bytes para conferir", async () => {
  const { state, files } = service();
  const drive = create();
  await drive.connect();
  state.corrupt = true;
  await expect(drive.saveArtifact(output)).rejects.toBeInstanceOf(DriveChangedError);
  const file = files.get("drive-1")!;
  delete file.entry.sha256Checksum;
  file.data[0] = 0;
  await expect(drive.saveArtifact(output)).rejects.toBeInstanceOf(DriveChangedError);
});

test("SM-53 · o Drive recebe os mesmos bytes e a revisão do ZIP MIDI sem duplicar a entrega", async () => {
  const { requests, files } = service();
  const drive = create();
  const options = { format:"midi" as const, midiGroups:true };
  const frozen = freezeExport(concert(), options, 18, "midi-grupos");
  const file = await renderArtifact(frozen);
  await drive.connect();
  const item = await drive.saveArtifact(file);
  expect(item).toMatchObject({ name:"Teste vozes · grade · r18.zip", revision:18, requestId:"midi-grupos" });
  const sent = files.get(item.id)!;
  expect(sent.entry.mimeType).toBe("application/zip");
  expect(sent.data).toEqual(file.bytes);
  expect(sent.entry.appProperties.checksum).toBe(await digest(file.bytes));
  expect(await drive.saveArtifact(await renderArtifact(frozen))).toEqual(item);
  expect(requests.filter(r => r.method==="PUT")).toHaveLength(1);
  expect(await drive.list()).toEqual([]);
});

test("envia PDF, MP3, MIDI, MusicXML, MXL e ZIP com MIME e nome da revisão", async () => {
  const { files } = service();
  const drive = create();
  await drive.connect();
  const pdf = await PDFDocument.create();
  pdf.addPage();
  const mid = midiBytes(p);
  const formats = [
    ["pdf", "application/pdf", await pdf.save()],
    ["mp3", "audio/mpeg", renderMp3(p)],
    ["mid", "audio/midi", mid],
    ["musicxml", "application/vnd.recordare.musicxml+xml", writeXml(p).bytes],
    ["mxl", "application/vnd.recordare.musicxml", writeXml(p, "mxl").bytes],
    ["zip", "application/zip", zipSync({ "ensaio.mid": mid })],
  ] as const;
  for (const [ext, mime, bytes] of formats) {
    const name = "Conjunto · r18." + ext;
    const item = await drive.saveArtifact({ ...output, requestId: "saida-" + ext, name, mime, bytes });
    const file = files.get(item.id)!;
    expect(file.entry).toMatchObject({ name, mimeType: mime });
    expect(await digest(file.data)).toBe(await digest(bytes));
  }
  expect(await drive.list()).toEqual([]);
}, 30000);

test("rejeita nome, MIME e corpo inválidos e bloqueia a criação em busca incompleta", async () => {
  const { state, files } = service();
  const drive = create();
  await drive.connect();
  await expect(drive.saveArtifact({ ...output, bytes: new Uint8Array() })).rejects.toThrow();
  await expect(drive.saveArtifact({ ...output, name: "../invalido.mid" })).rejects.toThrow();
  await expect(drive.saveArtifact({ ...output, mime: "text/html" })).rejects.toThrow();
  state.incomplete = true;
  await expect(drive.saveArtifact(output)).rejects.toThrow();
  expect(files.size).toBe(0);
});

test.each([false,true])("SM-56 · confirmar bytes sem resumo em drive compartilhado, mudança simultânea %s", async move => {
  const {state, files, requests} = service();
  const drive = create();
  await drive.connect();
  const original = await drive.saveArtifact(output);
  const file = files.get(original.id)!;
  delete file.entry.sha256Checksum;
  state.shared = !move;
  state.moveDuringRead = move;
  const retry = drive.saveArtifact(output);
  if (move) await expect(retry).rejects.toBeInstanceOf(DriveChangedError);
  else await expect(retry).resolves.toEqual(original);
  expect(requests.filter(r => r.method === "PUT")).toHaveLength(1);
  expect(file.data).toEqual(output.bytes);
});
