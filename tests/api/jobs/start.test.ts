import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { afterEach, expect, test, vi } from "vitest";
import { unzipSync, zipSync } from "fflate";
import { readXml } from "../../../src/workers/import/xml";
import { parseRequest, prepareFile } from "../../../src/api/jobs/contracts";
import { freezeExport, renderArtifact } from "../../../src/workers/export/artifact";
import { midiBytes } from "../../../src/core/play/midi";
import { concert } from "../../workers/export/midi-fixture";
import { createScore, demo } from "../../../src/web/music";
import { readProject, type Project } from "../../../src/core/archive";
import type { JobOptions } from "../../../src/api/jobs/start";
import { createApi } from "../../../src/api/http";
import { serverRenderers } from "../../../src/api/jobs/render";
import { Scores, type Documents } from "../../../src/api/scores";
import ensemble from "../../fixtures/ensemble.json";

// Compartilhar o mesmo banco entre instâncias, com transações serializadas como no adaptador.
function database(): Documents {
  const rows = new Map<string, unknown>();
  const read = async (path: string) => structuredClone(rows.get(path));
  let tail = Promise.resolve();
  return {
    read,
    async list(path) {
      return [...rows].filter(([key]) => key.slice(0, key.lastIndexOf("/")) === path).map(([, row]) => row);
    },
    atomic(work) {
      const run = tail.then(async () => {
        const changes = new Map<string, unknown>();
        const result = await work({ read, write: (path, value) => changes.set(path, structuredClone(value)) });
        changes.forEach((value, key) => rows.set(key, value));
        return result;
      });
      tail = run.then(() => undefined, () => undefined);
      return run;
    },
  };
}

const owner = "conta-a", visitor = "conta-b";
const origin = "https://editor.example";
const label = new TextEncoder().encode("entrega de teste");
const servers = new Set<ReturnType<typeof createApi>>();
afterEach(async () => {
  for (const server of servers) {
    server.close();
    await once(server, "close");
  }
  servers.clear();
});

async function start(db = database(), options: JobOptions = {}) {
  const scores = new Scores(db);
  const verify = async (uid: string) => ({ uid, firebase: { sign_in_provider: "google.com" } });
  const api = createApi(scores, [origin], verify, options);
  servers.add(api);
  api.listen(0, "127.0.0.1");
  await once(api, "listening");
  const baseUrl = "http://127.0.0.1:" + (api.address() as AddressInfo).port;
  const call = (path: string, uid = owner, method = "GET", body?: unknown) =>
    fetch(baseUrl + path, {
      method,
      headers: { Origin: origin, Authorization: uid ? "Bearer " + uid : "", "Content-Type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const save = (revision: number) => {
    const project = structuredClone(ensemble);
    project.score.title = "Ensaio na revisão " + revision;
    project.score.revision = revision;
    return scores.save(owner, "ensemble", { base: revision - 1, operationId: "r" + revision, project });
  };
  const post = (data: unknown, uid = owner) => call("/exports", uid, "POST", data);
  async function submit(data: unknown): Promise<string> {
    const response = await post(data);
    expect(response.status).toBe(202);
    const result = await response.json();
    expect(result.jobId).toEqual(expect.any(String));
    return "/jobs/" + result.jobId;
  }
  async function waitFor(path: string, status: string) {
    await vi.waitFor(async () => {
      const response = await call(path);
      expect(response.status).toBe(200);
      expect((await response.json()).status).toBe(status);
    }, { interval: 20, timeout: 6000 });
  }
  return { save, call, post, submit, waitFor };
}

const request = { scoreId: "ensemble", revisionId: 1, format: "solano", operationId: "exportar" };
function gate() {
  let unblock!: () => void;
  const waiting = new Promise<void>(resolve => { unblock = resolve; });
  return { unblock, waiting };
}

test("SM-51 aceita 202, enfileira por titular e entrega r18 mesmo depois de salvar r19", async () => {
  const hold = gate();
  const { save, submit, call, waitFor } = await start(database(), {
    renderers: { pdf: async () => { await hold.waiting; return label; } },
  });
  for (let revision = 1; revision <= 18; revision++) await save(revision);
  const first = await submit({ ...request, format: "pdf", operationId: "primeiro", revisionId: 18 });
  await waitFor(first, "processing");
  const path = await submit({ ...request, revisionId: 18 });
  expect(await (await call(path)).json()).toMatchObject({ status: "queued", revisionId: 18 });
  expect((await call(path + "/download")).status).toBe(409);
  await save(19);
  hold.unblock();
  await waitFor(path, "ready");
  const result = await call(path + "/download");
  expect(result.status).toBe(200);
  expect(result.headers.get("cache-control")).toContain("no-store");
  expect(result.headers.get("content-disposition")).toMatch(/attachment.*\.solano/);
  const reopened = await readProject(new Uint8Array(await result.arrayBuffer()));
  expect(reopened).toMatchObject({ status: "ok", project: { score: { title: "Ensaio na revisão 18" } } });
});

test("I05 um segundo UID não cria, consulta, cancela nem baixa um pedido alheio", async () => {
  const { save, submit, post, call, waitFor } = await start();
  await save(1);
  const path = await submit(request);
  await waitFor(path, "ready");
  expect((await post(request, visitor)).status).toBe(404);
  expect((await post({ ...request, uid: owner }, visitor)).status).toBe(422);
  for (const [url, method] of [[path, "GET"], [path, "DELETE"], [path + "/download", "GET"]] as const) {
    const response = await call(url, visitor, method);
    expect(response.status).toBe(404);
    expect(await response.text()).not.toMatch(/ensemble|Ensaio|solano|revisionId/);
    expect((await call(url, "", method)).status).toBe(401);
  }
  expect((await call(path + "/download")).status).toBe(200);
  expect((await call(path, owner, "OPTIONS")).headers.get("access-control-allow-methods")).toContain("DELETE");
});

test("reenvios concorrentes compartilham o pedido e não permitem trocar escopo ou formato", async () => {
  let runs = 0;
  const { save, submit, post, waitFor } = await start(database(), {
    renderers: { pdf: () => { runs++; return label; } },
  });
  await save(1);
  const body = { ...request, format: "pdf", parts: ["p0"] };
  const [a, b] = await Promise.all([submit(body), submit(body)]);
  expect(a).toBe(b);
  await waitFor(a, "ready");
  expect(await submit(body)).toBe(a);
  expect(runs).toBe(1);
  expect((await post({ ...body, parts: ["p1"] })).status).toBe(409);
  expect((await post(request)).status).toBe(409);
});

test("cancelar um trabalho ativo ou em espera impede a publicação tardia", async () => {
  const hold = gate();
  let signal: AbortSignal | undefined;
  const { save, submit, waitFor, call } = await start(database(), {
    renderers: { pdf: async (_project: Project, _request: unknown, s: AbortSignal) => {
      signal = s;
      await hold.waiting;
      return label;
    } },
  });
  await save(1);
  const active = await submit({ ...request, format: "pdf" });
  await vi.waitFor(() => expect(signal).toBeDefined());
  const queued = await submit({ ...request, operationId: "espera" });
  for (const path of [queued, active]) {
    expect((await call(path, owner, "DELETE")).status).toBe(200);
    expect((await call(path, owner, "DELETE")).status).toBe(200);
  }
  expect(signal!.aborted).toBe(true);
  hold.unblock();
  const after = await submit({ ...request, operationId: "ultimo" });
  await waitFor(after, "ready");
  for (const path of [queued, active]) {
    expect((await call(path + "/download")).status).toBe(409);
    await waitFor(path, "cancelled");
  }
});

test("uma segunda instância lê os blocos da entrega, e o prazo encerra acesso e download", async () => {
  let now = 100;
  const db = database();
  const bytes = new Uint8Array(1024 * 1024 + 1);
  bytes[0] = 73;
  bytes[bytes.length - 1] = 71;
  const options = { now: () => now, ttlMs: 1000, renderers: { pdf: () => bytes } };
  const a = await start(db, options);
  await a.save(1);
  const path = await a.submit({ ...request, format: "pdf" });
  await a.waitFor(path, "ready");
  const b = await start(db, options);
  const output = new Uint8Array(await (await b.call(path + "/download")).arrayBuffer());
  expect([output.length, output[0], output.at(-1)]).toEqual([bytes.length, 73, 71]);
  now += 1001;
  expect((await b.call(path)).status).toBe(404);
  expect((await a.call(path + "/download")).status).toBe(404);
});

test("limita a fila, rejeita resultado excessivo e oculta detalhes internos do processador", async () => {
  const hold = gate();
  const { save, submit, post, waitFor, call } = await start(database(), {
    maxPending: 1, maxBytes: 16,
    renderers: {
      pdf: async () => { await hold.waiting; return new Uint8Array(17); },
      mp3: () => { throw new Error("detalhe privado do serviço"); },
    },
  });
  await save(1);
  const path = await submit({ ...request, format: "pdf" });
  expect((await post({ ...request, operationId: "outro" })).status).toBe(429);
  hold.unblock();
  await waitFor(path, "failed");
  const broken = await submit({ ...request, format: "mp3", operationId: "outro" });
  await waitFor(broken, "failed");
  expect(await (await call(broken)).text()).not.toContain("privado");
  expect((await call(broken + "/download")).status).toBe(409);
});

test("a validação rejeita escopo inválido e a saída MIDI só inclui a parte pedida", async () => {
  const { save, submit, post, waitFor, call } = await start();
  await save(1);
  expect((await post({ ...request, revisionId: 2 })).status).toBe(404);
  for (const invalid of [
    { revisionId: 0 }, { format: "exe" }, { parts: ["outra"] }, { parts: ["p0", "p0"] },
    { options: { scope: "bad" } }, { options: { mix: { p0: { pan: 2 } } } },
    { options: { mix: { outra: { solo: true } } } }, { options: { owner: "outra" } },
  ]) expect((await post({ ...request, ...invalid })).status).toBe(422);
  const path = await submit({ ...request, format: "midi", parts: ["p0"] });
  await waitFor(path, "ready");
  const response = await call(path + "/download");
  expect(response.headers.get("content-type")).toMatch(/audio\/midi/);
  const bytes = new Uint8Array(await response.arrayBuffer());
  expect([...bytes.slice(0, 4)]).toEqual([77, 84, 104, 100]);
  expect(bytes[11]).toBe(2);
});

test("uma falha por tempo libera a próxima tarefa sem publicar um resultado atrasado", async () => {
  const hold = gate();
  const { save, submit, waitFor, call } = await start(database(), {
    timeoutMs: 120, renderers: { pdf: async () => { await hold.waiting; return label; } },
  });
  await save(1);
  const first = await submit({ ...request, format: "pdf" });
  const next = await submit({ ...request, operationId: "segunda" });
  await waitFor(first, "failed");
  await waitFor(next, "ready");
  hold.unblock();
  expect((await call(first + "/download")).status).toBe(409);
});

test("retoma uma execução interrompida ao consultar a fila, sem substituir o resultado novo", async () => {
  const db = database(), hold = gate();
  let now = 0;
  const clock = { now: () => now, timeoutMs: 10_000, ttlMs: 60_000 };
  const first = await start(db, { ...clock, renderers: { pdf: async () => {
    await hold.waiting;
    return new Uint8Array([1]);
  } } });
  await first.save(1);
  const path = await first.submit({ ...request, format: "pdf" });
  await first.waitFor(path, "processing");
  now += 11_000;
  const second = await start(db, { ...clock, renderers: { pdf: () => new Uint8Array([2]) } });
  await second.waitFor(path, "ready");
  hold.unblock();
  const next = await first.submit({ ...request, operationId: "apos-retomada" });
  await first.waitFor(next, "ready");
  const download = await first.call(path + "/download");
  expect([...new Uint8Array(await download.arrayBuffer())]).toEqual([2]);
});

test("o renderizador recebe a mistura autorizada e pode devolver avisos ao dono", async () => {
  const mix = { p0: { volume: 0.7, pan: -0.4, instrument: "clarinet" } };
  let received: unknown;
  const { save, submit, call, waitFor } = await start(database(), {
    renderers: { mp3: (_project: Project, data: unknown) => {
      received = data;
      return { bytes: label, warnings: ["Síntese aproximada."] };
    } },
  });
  await save(1);
  const body = { ...request, format: "mp3", parts: ["p0"], options: { mix, scope: "current" } };
  const path = await submit(body);
  await waitFor(path, "ready");
  expect(received).toMatchObject(body);
  expect(await (await call(path)).json()).toMatchObject({ warnings: ["Síntese aproximada."], download: path + "/download" });
});

test("o trecho da fila usa limites inclusivos e mantém somente os ataques escolhidos", async () => {
  const db = database();
  const project = createScore("Trecho", "flute", 3);
  for (const [index, measure] of project.score.parts[0]!.measures.entries()) {
    const voice = measure.voices[0]!;
    voice.events = [{
      id: voice.events[0]!.id, kind: "note", midi: 60 + index * 2, start: [0, 1], duration: [1, 1],
    }];
  }
  await new Scores(db).save(owner, project.score.id, { base: 0, operationId: "trecho", project });
  const { post, submit, call, waitFor } = await start(db);
  const body = { ...request, scoreId: project.score.id, format: "midi" };
  const path = await submit({ ...body, options: { startMeasure: 1, endMeasure: 1 } });
  await waitFor(path, "ready");
  const midi = new Uint8Array(await (await call(path + "/download")).arrayBuffer());
  const attacks = [...midi].flatMap((status, i) => status === 144 && midi[i + 2]! > 0 ? [midi[i + 1]] : []);
  expect(attacks).toEqual([62]);
  const candidate = { ...body, operationId: "fora" };
  for (const options of [
    { startMeasure: -1 }, { startMeasure: 2, endMeasure: 1 }, { endMeasure: 3 }, { startMeasure: 0.5 },
  ]) expect((await post({ ...candidate, options })).status).toBe(422);
});

test("um trecho MP3 mantém a revisão inteira para calcular o andamento de entrada", async () => {
  let received: unknown;
  const { save, submit, waitFor } = await start(database(), {
    renderers: { mp3: (project, request) => {
      received = { count: project.score.parts.length, revisionId: request.revisionId, options: request.options };
      return label;
    } },
  });
  await save(1);
  const options = { startMeasure: 0, endMeasure: 0, linear: true };
  const path = await submit({ ...request, format: "mp3", parts: ["p0"], options });
  await waitFor(path, "ready");
  expect(received).toEqual({ count: 6, revisionId: 1, options });
});

test("SM-53 · só o consentimento MIDI pode autorizar um lote e pedidos antigos continuam válidos", () => {
  const plain = { scoreId:"grade", revisionId:1, operationId:"arquivos", format:"midi", options:{}, parts:[] };
  const request = { ...plain, options: { midiGroups:true } };
  expect(parseRequest(plain)).toEqual(plain);
  expect(parseRequest(request)).toEqual(request);
  expect(parseRequest({ ...plain, options: { midiGroups:false } })).toEqual(plain);
  for (const format of ["pdf", "musicxml", "mxl", "mp3", "solano"])
    expect(() => parseRequest({ ...request, format })).toThrow();
  for (const midiGroups of [null, 1, "true", {}])
    expect(() => parseRequest({ ...plain, options: { midiGroups } })).toThrow();
  const bytes = zipSync({ "01.mid": midiBytes(concert(), { endMeasure: 0 }) });
  expect(() => prepareFile(parseRequest(plain), "x", { bytes })).toThrow();
  expect(prepareFile(parseRequest(request), "x", { bytes, mime:"application/zip" }).bundle).toBe(true);
  expect(() => prepareFile(parseRequest(request), "x", { bytes, mime:"audio/midi" })).toThrow();
});

test.each(["mínimo","worker"])("SM-53 · o serviço %s entrega a r1 mesmo após editar a grade", async mode => {
  const db = database();
  const { submit, post, call, waitFor } = await start(db, mode==="worker" ? { renderers:serverRenderers } : {});
  const scores = new Scores(db);
  const p = concert();
  p.score.revision = 1;
  const scoreId = p.score.id;
  await scores.save(owner, scoreId, { base:0, operationId:"grade-1", project:p });
  const newer = structuredClone(p);
  newer.score.revision = 2;
  newer.score.title = "Outra versão";
  newer.score.parts.at(-1)!.measures[1]!.bpm = 190;
  await scores.save(owner, scoreId, { base:1, operationId:"grade-2", project:newer });
  const base = { format:"midi" as const, midiGroups:true };
  const original = await renderArtifact(freezeExport(p, base, 1));
  const order = { scoreId, revisionId:1, operationId:"midi-1", format:"midi", options:{ midiGroups:true } };
  const legacy = await post({ ...order, operationId:"antigo", options:{} });
  expect(legacy.status).toBe(422);
  const path = await submit(order);
  await waitFor(path, "ready");
  const receipt = await (await call(path)).json();
  expect(receipt).toMatchObject({ mime:"application/zip", name:"Teste vozes grade r1.zip", revisionId:1 });
  expect(receipt.warnings.join(" ")).toMatch(/2 arquivos.*canal 10/i);
  const response = await call(path + "/download");
  expect(response.headers.get("content-type")).toBe("application/zip");
  expect(response.headers.get("content-disposition")).toContain(receipt.name);
  expect(new Uint8Array(await response.arrayBuffer())).toEqual(original.bytes);
  expect(await submit(order)).toBe(path);
  const parts = p.score.parts.slice(0, 4).map(part=>part.id);
  const selection = await submit({ ...order, parts, operationId:"selecao" });
  await waitFor(selection, "ready");
  const bundle = await call(selection + "/download");
  const entries = unzipSync(new Uint8Array(await bundle.arrayBuffer()));
  expect(Object.values(entries)).toEqual([parts.slice(0,3), parts.slice(3)].map(ids=>midiBytes(p, { parts:ids })));
}, 20000);

test("SM-51 processadores de projeto e MIDI preservam a revisão e o escopo", async () => {
  const { save, submit, call, waitFor } = await start(database(), { renderers: serverRenderers });
  await save(1);
  const native = await submit(request);
  const midi = await submit({ ...request, format: "midi", parts: ["p0", "p1"], operationId: "faixas" });
  await waitFor(native, "ready");
  await waitFor(midi, "ready");
  const copy = await call(native + "/download");
  expect(copy.headers.get("content-disposition")).toMatch(/Ensaio.*r1\.solano/);
  const reopened = await readProject(new Uint8Array(await copy.arrayBuffer()));
  expect(reopened).toMatchObject({ status: "ok", project: { score: { revision: 1 } } });
  const file = await call(midi + "/download");
  expect(file.headers.get("content-type")).toBe("audio/midi");
  expect(new DataView(await file.arrayBuffer()).getUint16(10)).toBe(3);
}, 15_000);

test.each(["musicxml", "mxl"])("SM-51 a entrega %s individual pode ser reaberta como uma parte", async format => {
  const { save, submit, call, waitFor } = await start(database(), { renderers: serverRenderers });
  await save(1);
  const path = await submit({ ...request, format, parts: ["p0"] });
  await waitFor(path, "ready");
  const file = await call(path + "/download");
  expect(file.headers.get("content-type")).toBe(format === "mxl"
    ? "application/vnd.recordare.musicxml" : "application/vnd.recordare.musicxml+xml");
  const loaded = readXml(new Uint8Array(await file.arrayBuffer()));
  expect(loaded.project.score.parts).toHaveLength(1);
  expect(loaded.project.instruments[0]?.writtenOffset).toBe(2);
}, 12_000);

test.each(["musicxml", "mxl"])("a folha de exercícios %s sai como ZIP com três documentos", async format => {
  const db = database();
  const project = demo();
  await new Scores(db).save(owner, project.score.id, { project, base: 0, operationId: "salvar" });
  const { submit, call, waitFor } = await start(db, { renderers: serverRenderers });
  const path = await submit({ ...request, scoreId: project.score.id, format });
  await waitFor(path, "ready");
  const file = await call(path + "/download");
  expect(file.headers.get("content-type")).toBe("application/zip");
  expect(file.headers.get("content-disposition")).toMatch(/r1\.zip/);
  const files = Object.entries(unzipSync(new Uint8Array(await file.arrayBuffer())));
  expect(files).toHaveLength(3);
  for (const [name, bytes] of files) {
    expect(name.endsWith("." + format)).toBe(true);
    expect(readXml(bytes).project.score.parts[0]!.measures).toHaveLength(4);
  }
}, 12_000);

test("um adaptador de pacote PDF pode indicar ZIP sem expor caminhos no cabeçalho", async () => {
  const { save, submit, call, waitFor } = await start(database(), {
    renderers: { pdf: () => ({
      bytes: zipSync({ "leia-me.txt": label }), mime: "application/zip", name: "../Pasta/Exercícios\r\nAula.zip",
    }) },
  });
  await save(1);
  const path = await submit({ ...request, format: "pdf" });
  await waitFor(path, "ready");
  const file = await call(path + "/download");
  expect(file.headers.get("content-type")).toBe("application/zip");
  expect(file.headers.get("content-disposition")).toMatch(/^attachment; filename="[^/\r\n"]+\.zip"$/);
  expect(file.headers.get("content-disposition")).not.toContain("..");
});

test("SM-54 o MP3 exige aceite da síntese e entrega áudio com aviso de aproximação", async () => {
  const { save, post, submit, call, waitFor } = await start(database(), { renderers: serverRenderers });
  await save(1);
  const audio = { ...request, format: "mp3", parts: ["p0"] };
  const denied = await post(audio);
  expect(denied.status).toBe(422);
  expect(await denied.text()).toMatch(/síntese|timbre/i);
  const path = await submit({ ...audio, options: { allowSubstitutes: true } });
  await waitFor(path, "ready");
  expect((await (await call(path)).json()).warnings.join(" ")).toMatch(/síntese/i);
  const file = await call(path + "/download");
  expect(file.headers.get("content-type")).toBe("audio/mpeg");
  const bytes = new Uint8Array(await file.arrayBuffer());
  expect(bytes.length).toBeGreaterThan(4096);
  expect(bytes[0]).toBe(255);
  expect(bytes[1]! & 224).toBe(224);
}, 15_000);

test("SM-54 permite interromper a codificação sem bloquear o laço HTTP", async () => {
  const p = demo();
  const controller = new AbortController();
  const task = Promise.resolve(serverRenderers.mp3(p, {
    ...request, scoreId: p.score.id, format: "mp3", parts: [], options: { allowSubstitutes: true },
  }, controller.signal));
  const stopped = expect(task).rejects.toMatchObject({ name: "AbortError" });
  setImmediate(() => controller.abort());
  await stopped;
}, 10_000);
