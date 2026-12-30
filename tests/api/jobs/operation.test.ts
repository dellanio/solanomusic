import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { expect, test, vi } from "vitest";
import { createApi } from "../../../src/api/http";
import { parseRequest } from "../../../src/api/jobs/contracts";
import { Jobs, type Renderer } from "../../../src/api/jobs/start";
import { JobStore } from "../../../src/api/jobs/store";
import { userPath } from "../../../src/api/scores";
import { day, owner, other, setup } from "../privacy/fixture";

function request(operationId: string) {
  return { operationId, scoreId: "pauta", revisionId: 1, format: "mp3" };
}

function gate() {
  let release!: () => void;
  const wait = new Promise<void>(resolve => { release = resolve; });
  return { release, wait };
}

const result = Uint8Array.of(73, 48, 53);

test("SM-51 · cancelar em B interrompe A e a conta só volta a renderizar após a liberação", async () => {
  const { save, scores } = await setup();
  await save(0);
  const draining = gate(), starts: string[] = [];
  let interrupted = false;
  const render: Renderer = async (_, input, signal) => {
    starts.push(input.operationId);
    if (input.operationId === "um") {
      signal.addEventListener("abort", () => { interrupted = true; }, { once: true });
      await draining.wait;
    }
    return result;
  };
  const a = new Jobs(scores, { renderers: { mp3: render } });
  const b = new Jobs(scores, { renderers: { mp3: render } });
  try {
    const first = await a.enqueue(owner, request("um"));
    await vi.waitFor(() => expect(starts).toEqual(["um"]));
    const next = await b.enqueue(owner, request("dois"));
    expect(await b.cancel(owner, first.jobId)).toMatchObject({ status: "cancelled" });
    await vi.waitFor(() => expect(interrupted).toBe(true), { timeout: 4000 });
    expect((await b.status(owner, next.jobId)).status).toBe("queued");
    expect(starts).toEqual(["um"]);
    draining.release();
    await vi.waitFor(async () => expect((await b.status(owner, next.jobId)).status).toBe("ready"));
    expect(starts).toEqual(["um", "dois"]);
    await expect(a.download(owner, first.jobId)).rejects.toMatchObject({ status: 409 });
  } finally {
    draining.release();
  }
}, 8000);

test("SM-51 · uma única consulta antes do prazo basta para retomar uma tentativa órfã", async () => {
  const { save, scores } = await setup();
  await save(0);
  const db = new JobStore(scores.db, Date.now);
  const queued = await db.enqueue(owner, parseRequest(request("um")), 8, day);
  const lost = (await db.claim(owner, 400))!;
  const render = vi.fn(() => result);
  const otherWorker = new Jobs(scores, { renderers: { mp3: render } });
  expect(await otherWorker.status(owner, queued.jobId)).toMatchObject({ status: "processing" });
  await vi.waitFor(() => expect(render).toHaveBeenCalledTimes(1), { timeout: 2400 });
  await db.finish(owner, lost, [], { bytes: Uint8Array.of(0), filename: "atrasado.mp3", bundle: false });
  expect([...(await otherWorker.download(owner, queued.jobId)).bytes]).toEqual([...result]);
});

test("SM-51 · duas interrupções seguidas não bloqueiam o próximo pedido", async () => {
  const { save, scores, clock } = await setup();
  await save(0);
  const db = new JobStore(scores.db, () => clock.now);
  const first = await db.enqueue(owner, parseRequest(request("um")), 8, day);
  const second = await db.enqueue(owner, parseRequest(request("dois")), 8, day);
  for (let i = 0; i < 2; i++) {
    expect((await db.claim(owner, 100))?.jobId).toBe(first.jobId);
    clock.now += 100;
  }
  expect((await db.claim(owner, 100))?.jobId).toBe(second.jobId);
  expect(await db.get(owner, first.jobId)).toMatchObject({ status: "failed", errorCode: "interrupted" });
});

test("SM-51 · uma conta em execução não toma a vez de outra que ainda espera", async () => {
  const { save, scores } = await setup();
  const inputs = [owner, other, "c", "d", "e"];
  for (const uid of inputs) await save(0, uid);
  const first = gate(), others = gate(), starts: string[] = [];
  const jobs = new Jobs(scores, { renderers: {
    mp3: async (_, input) => {
      starts.push(input.operationId);
      await (input.operationId === owner ? first : others).wait;
      return result;
    },
  } });
  try {
    for (const uid of inputs.slice(0, 4)) await jobs.enqueue(uid, request(uid));
    await vi.waitFor(() => expect(starts).toHaveLength(4));
    await jobs.enqueue(owner, request("repetir"));
    await jobs.enqueue("e", request("estreia"));
    first.release();
    await vi.waitFor(() => expect(starts).toHaveLength(5));
    expect(starts[4]).toBe("estreia");
  } finally {
    first.release();
    others.release();
  }
});

test("SM-60 · fechar a API interrompe o trabalho local e devolve a mesma revisão à fila", async () => {
  const { scores, save } = await setup();
  await save(0);
  const held = gate();
  let rendering: AbortSignal | undefined;
  const api = createApi(scores, [], async () => ({ uid: owner, firebase: { sign_in_provider: "google.com" } }), {
    renderers: { mp3: async (_, _input, signal) => {
      rendering = signal;
      signal.addEventListener("abort", held.release, { once: true });
      await held.wait;
      return Uint8Array.of(0);
    } },
  });
  try {
    api.listen(0, "127.0.0.1");
    await once(api, "listening");
    const response = await fetch("http://127.0.0.1:" + (api.address() as AddressInfo).port + "/exports", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer controle" },
      body: JSON.stringify(request("um")),
    });
    expect(response.status).toBe(202);
    const { jobId } = await response.json();
    await vi.waitFor(() => expect(rendering).toBeDefined());
    const closed = once(api, "close");
    api.close();
    await closed;
    expect(rendering!.aborted).toBe(true);
    const db = new JobStore(scores.db, Date.now);
    await vi.waitFor(async () => expect(await db.get(owner, jobId)).toMatchObject({ status: "queued" }));
    const replacement = new Jobs(scores, { renderers: { mp3: () => result } });
    expect(await replacement.status(owner, jobId)).toMatchObject({ revisionId: 1 });
    await vi.waitFor(async () => expect([...(await replacement.download(owner, jobId)).bytes]).toEqual([...result]));
  } finally {
    held.release();
    if (api.listening) api.close();
  }
});

test("SM-59 · a fila terminada descarta a mistura e mantém a idempotência", async () => {
  const { save, scores, rows, project } = await setup();
  await save(0);
  const jobs = new Jobs(scores, { renderers: { mp3: () => result } });
  const order = { ...request("um"), options: {
    scope: "current", mix: { [project.score.parts[0]!.id]: { volume: 0.71 } },
  } };
  const job = await jobs.enqueue(owner, order);
  await vi.waitFor(async () => expect((await jobs.status(owner, job.jobId)).status).toBe("ready"));
  expect(JSON.stringify(rows.get(userPath(owner) + "/jobQueues/exports"))).not.toMatch(/mix|volume|current/);
  expect((await jobs.enqueue(owner, order)).jobId).toBe(job.jobId);
  await expect(jobs.enqueue(owner, request("um"))).rejects.toMatchObject({ status: 409 });
});

test("SM-60 · o limite de 24 h remove blocos e o estado vazio, sem afetar a outra conta", async () => {
  const { save, scores, rows, clock } = await setup();
  await save(0);
  await save(0, other);
  const jobs = new Jobs(scores, { now: () => clock.now, renderers: { mp3: () => new Uint8Array(900_000) } });
  const first = await jobs.enqueue(owner, request("um"));
  await vi.waitFor(async () => expect((await jobs.status(owner, first.jobId)).status).toBe("ready"));
  clock.now += day - 1;
  expect((await jobs.download(owner, first.jobId)).bytes.length).toBe(900_000);
  const later = await jobs.enqueue(other, request("um"));
  await vi.waitFor(async () => expect((await jobs.status(other, later.jobId)).status).toBe("ready"));
  clock.now++;
  await expect(jobs.download(owner, first.jobId)).rejects.toMatchObject({ status: 404 });
  const residue = [...rows.keys()].filter(k => k.startsWith(userPath(owner) + "/") && /\/(exports|jobQueues)\//.test(k));
  expect(residue).toEqual([]);
  expect((await jobs.download(other, later.jobId)).bytes.length).toBe(900_000);
  expect((await scores.load(owner, "pauta")).revision).toBe(1);
});

test("I05 · perder acesso à revisão durante a leitura impede a entrega mesmo dentro das 24 h", async () => {
  const { save, scores, clock } = await setup();
  await save(0);
  await save(1);
  clock.now += 30 * day - 1;
  const jobs = new Jobs(scores, { now: () => clock.now, renderers: { mp3: () => result } });
  const job = await jobs.enqueue(owner, request("um"));
  await vi.waitFor(async () => expect((await jobs.status(owner, job.jobId)).status).toBe("ready"));
  const read = scores.db.read.bind(scores.db);
  scores.db.read = async path => {
    const data = await read(path);
    if (path.includes("/exports/")) clock.now++;
    return data;
  };
  await expect(jobs.download(owner, job.jobId)).rejects.toMatchObject({ status: 404 });
  await expect(jobs.status(owner, job.jobId)).rejects.toMatchObject({ status: 404 });
  expect((await scores.load(owner, "pauta")).revision).toBe(2);
});

test("SM-60 · a API que aguardava outra instância vê a vaga devolvida antes do prazo", async () => {
  const { scores, save } = await setup();
  await save(0);
  const store = new JobStore(scores.db, Date.now);
  const order = await store.enqueue(owner, parseRequest(request("um")), 8, day);
  const active = (await store.claim(owner, 120_000))!;
  const render = vi.fn(() => result);
  const standby = new Jobs(scores, { renderers: { mp3: render } });
  try {
    expect((await standby.status(owner, order.jobId)).status).toBe("processing");
    await new Promise<void>(resolve => setImmediate(resolve));
    expect(render).not.toHaveBeenCalled();
    await store.release(owner, active);
    expect((await standby.status(owner, order.jobId)).status).toBe("queued");
    await vi.waitFor(() => expect(render).toHaveBeenCalledTimes(1));
    await vi.waitFor(async () => expect((await standby.status(owner, order.jobId)).status).toBe("ready"));
  } finally {
    standby.close();
  }
});

test("SM-59 · a consulta interna respeita a página, recua quando ociosa e cessa no fechamento", async () => {
  const { scores } = await setup();
  const requests: [string | undefined, number][] = [];
  const jobs = new Jobs(scores, {
    async scanQueues(cursor, limit) {
      requests.push([cursor, limit]);
      return requests.length === 1 ? { owners: [], cursor: "pagina-2" } : { owners: [] };
    },
  });
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  try {
    await jobs.start();
    await vi.advanceTimersByTimeAsync(59_999);
    expect(requests).toEqual([[undefined, 8]]);
    await vi.advanceTimersByTimeAsync(1);
    expect(requests[1]).toEqual(["pagina-2", 8]);
    await vi.advanceTimersByTimeAsync(299_999);
    expect(requests).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(requests[2]).toEqual([undefined, 8]);
    jobs.close();
    await vi.advanceTimersByTimeAsync(day);
    expect(requests).toHaveLength(3);
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    jobs.close();
    vi.useRealTimers();
  }
});

test.each(["render_failed", "invalid_output"] as const)(
  "SM-60 · retém o código %s e o ID sem detalhes da falha ou exposição ao cliente",
  async code => {
    const { save, scores, rows } = await setup();
    await save(0);
    const jobs = new Jobs(scores, { renderers: {
      mp3() {
        if (code === "invalid_output") return new Uint8Array();
        throw new Error("segredo-marcador de controle");
      },
    } });
    const original = request("controle-falha");
    const order = await jobs.enqueue(owner, original);
    await vi.waitFor(async () => expect((await jobs.status(owner, order.jobId)).status).toBe("failed"));
    const document = rows.get(userPath(owner) + "/jobQueues/exports") as {
      jobs: { request: string; errorCode?: string; signature?: string }[];
      nextAt?: number;
    };
    const failed = document.jobs[0]!;
    expect(failed.errorCode).toBe(code);
    expect(JSON.parse(failed.request).operationId).toBe(original.operationId);
    expect(JSON.stringify(document)).not.toContain("segredo-marcador");
    const visible = await jobs.status(owner, order.jobId);
    expect(JSON.stringify(visible)).not.toMatch(/errorCode|segredo-marcador|controle-falha/);
    // Uma fila anterior não continha código, marca de coleta ou assinatura.
    delete failed.errorCode;
    delete failed.signature;
    delete document.nextAt;
    failed.request = JSON.stringify(parseRequest(original));
    expect((await jobs.status(owner, order.jobId)).status).toBe("failed");
    expect((await jobs.enqueue(owner, original)).jobId).toBe(order.jobId);
    jobs.close();
  },
);

test("SM-60 · o prazo do processamento tem código próprio sem publicar a entrega", async () => {
  const { scores, save, clock } = await setup();
  await save(0);
  const store = new JobStore(scores.db, () => clock.now);
  const input = parseRequest(request("prazo"));
  const order = await store.enqueue(owner, input, 8, day);
  const work = (await store.claim(owner, 120))!;
  clock.now += 120;
  await store.finish(owner, work, [], { filename: "teste.mp3", bytes: result, bundle: false });
  expect(await store.get(owner, order.jobId)).toMatchObject({ status: "failed", errorCode: "timeout" });
  await expect(store.download(owner, order.jobId)).rejects.toMatchObject({ status: 409 });
});

test("SM-51 · a mixagem recusa a chave reservada antes de normalizar os canais", () => {
  const mix = JSON.parse('{"p1":{"volume":0.5},"__proto__":{}}');
  expect(() => parseRequest({ ...request("mix"), options: { mix } }))
    .toThrow(expect.objectContaining({ status: 422 }));
  expect(parseRequest({ ...request("mix"), options: { mix: { p1: { volume: 0.5 } } } }).options.mix)
    .toEqual({ p1: { volume: 0.5 } });
  expect(parseRequest(request("simples"))).toEqual({ ...request("simples"), parts: [], options: {} });
});
