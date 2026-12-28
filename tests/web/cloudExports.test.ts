import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { CloudApi } from "../../src/web/cloud/client";
import { createScore } from "../../src/web/music";
import { freezeExport, type Artifact, type Frozen } from "../../src/workers/export/frozen";

type Run = (api: CloudApi, frozen: Frozen, signal: AbortSignal, stage: (s: string) => void) => Promise<Artifact>;
const modules = import.meta.glob<{ exportFromAccount: Run }>("../../src/web/cloud/*.ts", { eager: true });
const run = modules["../../src/web/cloud/exports.ts"]?.exportFromAccount;
beforeEach(() => expect(run, "SM-51 precisa de exportFromAccount no cliente autenticado").toBeTypeOf("function"));
afterEach(() => vi.unstubAllGlobals());

const origin = "https://api.example";
const jobId = crypto.randomUUID();
const path = "/jobs/" + jobId;
const project = createScore("Título local reservado", ["flute", "violin"], 3);
const ids = project.score.parts.map(part => part.id);
const partId = ids[1]!;
const frozen = freezeExport(project, { format: "midi" }, 18, "pedido-18");
const mime = "audio/midi";
const name = "Estudo grade r18.mid";
const download = path + "/download";
function status(fields: object = {}, http = 202) {
  return Response.json({
    jobId, scoreId: project.score.id, revisionId: 18, format: "midi", parts: [], status: "ready",
    expiresAt: Date.now() + 60_000, warnings: [], stage: "Pronto", download, mime, name, ...fields,
  }, { status: http });
}

function waiting(http = 202) {
  return status({ status: "queued", stage: "Na fila", download: undefined, mime: undefined, name: undefined }, http);
}

function file(type = mime, filename = name, data: BodyInit = "MThd", headers: Record<string, string> = {}) {
  return new Response(data, {
    headers: { "Content-Type": type, "Content-Disposition": 'attachment; filename="' + filename + '"', ...headers },
  });
}

function client() {
  const request = vi.fn();
  vi.stubGlobal("fetch", request);
  const token = vi.fn(async (force: boolean) => force ? "renovado" : "atual");
  const api = new CloudApi(origin, token);
  const cancel = new AbortController();
  const stages: string[] = [];
  const deliver = (f = frozen) => run!(api, f, cancel.signal, stage => stages.push(stage));
  return { api, request, token, cancel, stages, deliver };
}

test("SM-51 renova uma vez, repete a operação idêntica e consulta a r18 sem mandar a obra nem o UID", async () => {
  const { request, deliver, stages } = client();
  request.mockResolvedValueOnce(new Response(null, { status: 401 })).mockResolvedValueOnce(waiting())
    .mockResolvedValueOnce(status({ warnings: ["Revisar"] }, 200)).mockResolvedValueOnce(file());
  const result = await deliver();
  expect(result).toEqual({
    requestId: "pedido-18", revision: 18, scoreId: project.score.id, mime, name,
    warnings: ["Revisar"], bytes: new TextEncoder().encode("MThd"),
  });
  expect(stages.join(" ")).toMatch(/fila/i);
  expect(request.mock.calls.map(([url]) => url)).toEqual([
    origin + "/exports", origin + "/exports", origin + path, origin + download,
  ]);
  for (const [, init] of request.mock.calls) {
    expect(init).toMatchObject({ cache: "no-store", credentials: "omit", redirect: "error" });
    expect(init.headers.Authorization).toMatch(/^Bearer (atual|renovado)$/);
  }
  const first = request.mock.calls[0]![1], renewed = request.mock.calls[1]![1];
  expect(renewed.headers.Authorization).toBe("Bearer renovado");
  expect(renewed.body).toBe(first.body);
  expect(JSON.parse(first.body)).toEqual({
    scoreId: project.score.id, operationId: "pedido-18", revisionId: 18, format: "midi", parts: [], options: {},
  });
});

test("o trecho e a mistura atual seguem a parte escolhida, sem cabeçalhos ou propriedades extras", async () => {
  const { request, deliver } = client();
  const options = { allowSubstitutes: true, linear: true, startMeasure: 0, endMeasure: 1,
    scope: "current" as const, mix: { [partId]: { volume: 0.5, pan: 0 } } };
  const f = freezeExport(project, { format: "mp3", partId, ...options }, 18, "mp3");
  Object.assign(f.options, { uid: "outra-conta" });
  request.mockResolvedValueOnce(status({ format: "mp3", parts: [partId], mime: "audio/mpeg", name: "A r18.mp3" }))
    .mockResolvedValueOnce(file("audio/mpeg", "A r18.mp3", "ID3"));
  await deliver(f);
  expect(JSON.parse(request.mock.calls[0]![1].body)).toEqual({
    scoreId: project.score.id, operationId: "mp3", revisionId: 18, format: "mp3", parts: [partId], options,
  });
});

test("a saída completa não transmite a mistura temporária", async () => {
  const { request, deliver } = client();
  const f = freezeExport(project, { format: "midi", scope: "full", mix: { [partId]: { mute: true } } }, 18);
  request.mockResolvedValueOnce(status()).mockResolvedValueOnce(file());
  await deliver(f);
  expect(JSON.parse(request.mock.calls[0]![1].body).options).not.toHaveProperty("mix");
});

test("pacote PDF envia os IDs na ordem da grade e recebe ZIP", async () => {
  const { request, deliver } = client();
  const f = freezeExport(project, { format: "pdf", allParts: true }, 18);
  const bundle = { name: "Estudo partes r18.zip", mime: "application/zip" };
  request.mockResolvedValueOnce(status({ format: "pdf", parts: ids, ...bundle }))
    .mockResolvedValueOnce(file(bundle.mime, bundle.name, "PK\x03\x04"));
  await expect(deliver(f)).resolves.toMatchObject(bundle);
  const body = JSON.parse(request.mock.calls[0]![1].body);
  expect(body.parts).toEqual(ids);
  expect(body.options).not.toHaveProperty("allParts");
});

test("folha de exercícios em MXL admite um ZIP por blocos e preserva o aviso", async () => {
  const { request, deliver } = client();
  const f = freezeExport(project, { format: "mxl" }, 18);
  f.project.layouts.breaks.push(f.project.score.parts[0]!.measures[2]!.id);
  const bundle = { name: "Estudo grade r18.zip", mime: "application/zip", warnings: ["Um por exercício"] };
  request.mockResolvedValueOnce(status({ format: "mxl", ...bundle }))
    .mockResolvedValueOnce(file(bundle.mime, bundle.name, "PK\x03\x04"));
  await expect(deliver(f)).resolves.toMatchObject(bundle);
});

test("recusa revisão local zero, escopo incompatível ou pedido maior que 16 KiB antes da rede", async () => {
  const { request, deliver } = client();
  await expect(deliver({ ...frozen, revision: 0 })).rejects.toThrow();
  await expect(deliver({ ...frozen, options: { format: "pdf", allParts: true, partId } })).rejects.toThrow();
  await expect(deliver({ ...frozen, options: { format: "midi", endMeasure: 3 } })).rejects.toThrow();
  const mix = Object.fromEntries(Array.from({ length: 64 }, (_, i) =>
    ["p".repeat(120) + i, { instrument: "x".repeat(125), volume: 0.8 }]));
  await expect(deliver({ ...frozen, options: { format: "midi", scope: "current", mix } })).rejects.toThrow();
  expect(request).not.toHaveBeenCalled();
});

test("401 repetido não tenta outra conta nem retorna arquivo", async () => {
  const { request, deliver, token } = client();
  request.mockImplementation(async () => new Response(null, { status: 401 }));
  await expect(deliver()).rejects.toMatchObject({ status: 401 });
  expect(token.mock.calls).toEqual([[false], [true]]);
});

test("ao encerrar a sessão durante a leitura, a conta anterior não recebe bytes", async () => {
  const { request, deliver, api } = client();
  request.mockResolvedValueOnce(status()).mockImplementationOnce(async () => {
    api.dispose();
    return file();
  });
  await expect(deliver()).rejects.toMatchObject({ status: 401 });
  expect(request).toHaveBeenCalledTimes(2);
});

test("cancelar durante o POST ainda remove o pedido recém-aceito, sem baixar o resultado", async () => {
  const { request, deliver, cancel } = client();
  request.mockImplementationOnce(async () => { cancel.abort(); return waiting(); })
    .mockResolvedValueOnce(status({ status: "cancelled" }, 200));
  await expect(deliver()).rejects.toMatchObject({ name: "AbortError" });
  await expect.poll(() => request.mock.calls[1]?.[1].method).toBe("DELETE");
  expect(request.mock.calls[1]![0]).toBe(origin + path);
  expect(request.mock.calls[1]![1].signal.aborted).toBe(false);
  expect(request).toHaveBeenCalledTimes(2);
});

test("um pedido cancelado antes do envio não chega ao servidor", async () => {
  const { request, deliver, cancel } = client();
  cancel.abort();
  await expect(deliver()).rejects.toMatchObject({ name: "AbortError" });
  expect(request).not.toHaveBeenCalled();
});

test("recusa arquivo vencido e explica um 404 durante a espera", async () => {
  const { request, deliver } = client();
  request.mockResolvedValueOnce(status({ expiresAt: Date.now() - 1 }));
  await expect(deliver()).rejects.toThrow(/expir/i);
  request.mockResolvedValueOnce(waiting()).mockResolvedValueOnce(new Response(null, { status: 404 }));
  await expect(deliver()).rejects.toThrow(/expir/i);
  expect(request).toHaveBeenCalledTimes(3);
});

test("a consulta deve confirmar o mesmo pedido, sem redirecionar ao endereço informado", async () => {
  const { request, deliver } = client();
  request.mockResolvedValueOnce(waiting()).mockResolvedValueOnce(status({ jobId: crypto.randomUUID() }, 200));
  await expect(deliver()).rejects.toThrow();
  expect(request).toHaveBeenCalledTimes(2);
});

test.each([
  { scoreId: "outra-obra" }, { revisionId: 19 }, { uid: "outra-conta" }, { parts: [partId] },
  { format: "mp3" }, { name: "../r18.mid" }, { name: "A r19.mid" }, { name: "A r18.pdf" },
  { mime: "text/html" }, { mime: "application/zip", name: "A r18.zip" },
  { download: "https://terceiro.example/" }, { jobId: "../externo" },
])("recusa metadados incompatíveis antes de baixar %j", async fields => {
  const { request, deliver } = client();
  request.mockResolvedValueOnce(status(fields));
  await expect(deliver()).rejects.toThrow();
  expect(request).toHaveBeenCalledTimes(1);
});

test("recusa MIME, nome e tamanho incompatíveis mesmo após autorização", async () => {
  const { request, deliver } = client();
  for (const response of [
    file("text/html"), file(mime, "Outra r18.mid"), file(mime, name, ""),
    file(mime, name, "MThd", { "Content-Length": "5" }),
    file(mime, name, "MThd", { "Content-Length": "8388609" }),
    file(mime, name, new Uint8Array(8 * 1024 * 1024 + 1)),
  ]) {
    request.mockResolvedValueOnce(status()).mockResolvedValueOnce(response);
    await expect(deliver()).rejects.toThrow();
  }
  expect(request).toHaveBeenCalledTimes(12);
});
