// Executado dentro da imagem de produção, sem rede. A saída padrão carrega
// apenas o primeiro MP3. As medições textuais vão para a saída de diagnóstico.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { cpus, networkInterfaces } from "node:os";
import { performance } from "node:perf_hooks";
import { Jobs } from "../../src/api/jobs/start";
import type { Job } from "../../src/api/jobs/store";
import type { Renderer } from "../../src/api/jobs/contracts";
import { serverRenderers } from "../../src/api/jobs/render";
import { Scores, type Documents } from "../../src/api/scores";
import { audioPlan, tailSeconds } from "../../src/core/play/plan";
import { reference } from "../../tests/workers/audio/sample";
import { capacity, type ServiceSample } from "./audio-cost";

const cgroup = (path: string) => readFileSync("/sys/fs/cgroup/" + path, "utf8").trim();
const digest = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");
const [quota, period] = cgroup("cpu.max").split(" ").map(Number);
assert.equal(quota! / period!, capacity.vcpus);
assert.equal(Number(cgroup("memory.max")), capacity.gib * 1024 ** 3);
assert.equal(Object.values(networkInterfaces()).flat().some(net => net && !net.internal), false);
assert.ok(process.getuid!() > 0);

const project = reference();
project.score.revision = 1;
const plan = audioPlan(project);
const parts = new Set(plan.notes.map(note => note.partId)).size;
assert.equal(parts, 6);
assert.equal(plan.seconds, 180);
assert.equal(tailSeconds, 0.25);
const owner = "controle";
const scoreId = project.score.id;

console.error("SM59_ENV", JSON.stringify({
  node: process.version, arch: process.arch, cpu: cpus()[0]?.model,
  cpuMax: cgroup("cpu.max"), memoryMaxBytes: Number(cgroup("memory.max")),
  network: "none", rssIntervalMs: 20, tailSeconds, noteCount: plan.notes.length,
}));

// Mesmo contrato transacional do serviço. Cada ensaio começa com uma
// única revisão e uma fila vazia. Ler e escrever aqui não aciona o Firebase.
function database(onCommit: (job: Job) => void) {
  const rows = new Map<string, unknown>();
  const counts = { reads: 0, writes: 0, deletes: 0 };
  const read = async (key: string) => {
    counts.reads++;
    return structuredClone(rows.get(key));
  };
  let tail = Promise.resolve();
  const db: Documents = {
    read,
    async list() { throw new Error("A exportação não deve listar a coleção."); },
    atomic(work) {
      const task = tail.then(async () => {
        const staged = new Map<string, unknown>();
        const result = await work({
          read, write: (key, value) => staged.set(key, structuredClone(value)),
          remove: key => staged.set(key, undefined),
        });
        for (const [key, value] of staged) {
          if (value === undefined) {
            rows.delete(key);
            counts.deletes++;
          } else {
            rows.set(key, value);
            counts.writes++;
          }
        }
        for (const [key, value] of staged) {
          if (key.endsWith("/jobQueues/exports")) {
            const jobs = (value as { jobs: Job[] }).jobs;
            assert.equal(jobs.length, 1);
            onCommit(jobs[0]!);
          }
        }
        return result;
      });
      tail = task.then(() => undefined, () => undefined);
      return task;
    },
  };
  return { db, counts };
}

async function measure(run: number) {
  let t0 = 0;
  const since = () => performance.now() - t0;
  const clock = { queuedMs: -1, claimedMs: -1, renderStartMs: -1, renderEndMs: -1, readyMs: -1 };
  const done = Promise.withResolvers<Job>();
  const { db, counts } = database(job => {
    if (job.status === "queued") clock.queuedMs = since();
    else if (job.status === "processing") clock.claimedMs = since();
    else {
      clock.readyMs = since();
      done.resolve(job);
    }
  });
  const scores = new Scores(db);
  const receipt = await scores.save(owner, scoreId, { base: 0, operationId: "revisao", project });
  assert.equal(receipt.revision, 1);
  counts.reads = counts.writes = counts.deletes = 0;
  let starts = 0;
  const renderer: Renderer = async (score, request, signal) => {
    starts++;
    clock.renderStartMs = since();
    const output = await serverRenderers.mp3(score, request, signal);
    clock.renderEndMs = since();
    return output;
  };
  renderer.validate = (p, req) => serverRenderers.mp3.validate?.(p, req);
  const jobs = new Jobs(scores, { renderers: { mp3: renderer } });
  const rssStart = process.memoryUsage.rss();
  let memorySamples = 1, rssPeak = rssStart;
  const sampler = setInterval(() => {
    rssPeak = Math.max(rssPeak, process.memoryUsage.rss());
    memorySamples++;
  }, 20);
  const watchdog = setTimeout(() => done.reject(new Error("Entrega sem estado terminal.")), 130_000);
  try {
    const before = process.cpuUsage();
    t0 = performance.now();
    const ticket = await jobs.enqueue(owner, {
      scoreId, revisionId: receipt.revision, operationId: "audio-" + run,
      format: "mp3", parts: [], options: { allowSubstitutes: true, scope: "full" },
    });
    const job = await done.promise;
    assert.equal(job.jobId, ticket.jobId);
    assert.equal(job.status, "ready", job.warnings.join(" "));
    const file = await jobs.download(owner, ticket.jobId);
    const downloadedMs = since();
    const cpu = process.cpuUsage(before);
    const rssEnd = process.memoryUsage.rss();
    assert.equal(file.type, "audio/mpeg");
    assert.equal(digest(file.bytes), job.digest);
    assert.equal(starts, 1);
    const sample: ServiceSample = {
      run, revision: receipt.revision, musicSeconds: plan.seconds, parts, starts,
      status: job.status, ...clock, downloadedMs, userUs: cpu.user, systemUs: cpu.system,
      rssStart, rssPeak: Math.max(rssPeak, rssEnd), rssEnd, memorySamples: memorySamples + 1,
      bytes: file.bytes.length, sha256: job.digest, ...counts,
    };
    return { sample, bytes: file.bytes };
  } finally {
    clearInterval(sampler);
    clearTimeout(watchdog);
  }
}

let first: Uint8Array | undefined;
for (let run = 1; run <= 30; run++) {
  const { bytes, sample } = await measure(run);
  console.error("SM59_ROW", JSON.stringify(sample));
  if (!first) first = bytes;
  else assert.equal(Buffer.compare(bytes, first), 0, "Saída divergente para a mesma revisão.");
}
console.error("SM59_DONE", JSON.stringify({ maxRssBytes: process.resourceUsage().maxRSS * 1024 }));
process.stdout.write(first!);
