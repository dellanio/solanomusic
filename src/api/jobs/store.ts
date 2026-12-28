import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { ApiError, userPath, visible, type Documents, type Transaction } from "../scores";
import { media, parseRequest, requestLimit, type ExportRequest } from "./contracts";

const chunkBytes = 768 * 1024;
export const artifactLimit = 8 * 1024 * 1024;
export const jobLimit = 24;
const maxChunks = Math.ceil(artifactLimit / chunkBytes);
const time = z.number().int().nonnegative().safe();
const row = z.object({
  jobId: z.string().uuid(),
  request: z.string().max(requestLimit),
  status: z.enum(["queued", "processing", "ready", "cancelled", "failed"]),
  expiresAt: time,
  deadline: time,
  attempt: z.string().max(36),
  warnings: z.array(z.string().max(240)).max(8),
  chunks: z.number().int().nonnegative().max(maxChunks),
  digest: z.string().max(64),
  filename: z.string().max(160).regex(/^[A-Za-z0-9 _-]+\.[a-z0-9]+$/).optional(),
  bundle: z.boolean().optional(),
}).strict();

export type Job = z.infer<typeof row>;
const state = z.object({ jobs: z.array(row).max(jobLimit) }).strict();
const stages = {
  queued: "Na fila", processing: "Processando", ready: "Pronto", cancelled: "Cancelado", failed: "Falhou",
};

export function requestOf(job: Job) {
  return parseRequest(JSON.parse(job.request));
}

export function fileInfo(job: Job) {
  const { format, revisionId } = requestOf(job);
  const [mime, extension] = media[format];
  return {
    mime: job.bundle ? "application/zip" : mime,
    name: job.filename ?? "solano-r" + revisionId + "-" + job.jobId + "." + extension,
  };
}

export function describe(job: Job) {
  const { scoreId, revisionId, format, parts } = requestOf(job);
  const { jobId, status, expiresAt, warnings } = job;
  return {
    jobId, scoreId, revisionId, format, parts, status, expiresAt, warnings, stage: stages[status],
    ...(status === "ready" ? { download: "/jobs/" + jobId + "/download", ...fileInfo(job) } : {}),
  };
}

function chunkPath(uid: string, jobId: string, index: number) {
  return userPath(uid) + "/exports/j_" + jobId + "/solanoChunks/" + index;
}

function clear(tx: Transaction, uid: string, job: Job) {
  for (let i = 0; i < job.chunks; i++) {
    const path = chunkPath(uid, job.jobId, i);
    if (tx.remove) tx.remove(path);
    else tx.write(path, {});
  }
  job.chunks = 0;
  job.digest = "";
  delete job.filename;
  delete job.bundle;
}

function digest(bytes: Uint8Array) {
  return createHash("sha256").update(bytes).digest("hex");
}

function missing(): never {
  throw new ApiError(404, "Pedido indisponível.");
}

// Um documento pequeno por titular ordena a fila e arbitra a posse da execução
// entre instâncias. Os dados binários ficam fora do documento de estado.
export class JobStore {
  constructor(private readonly db: Documents, private readonly now: () => number) {}

  private async edit<T>(uid: string, change: (jobs: Job[], tx: Transaction, now: number) => T,
    scoreId?: string): Promise<T> {
    const path = userPath(uid) + "/jobQueues/exports";
    for (;;) {
      const result = await this.db.atomic(async tx => {
        const raw = await tx.read(path);
        const { jobs } = raw ? state.parse(raw) : { jobs: [] as Job[] };
        const now = this.now();
        // Expurgar um arquivo por transação limita os dados lidos ou removidos por vez.
        const expired = jobs.findIndex(job => job.expiresAt <= now);
        if (expired >= 0) {
          clear(tx, uid, jobs.splice(expired, 1)[0]!);
          tx.write(path, { jobs });
          return { retry: true } as const;
        }
        if (scoreId) await visible(tx, uid, scoreId);
        const before = JSON.stringify(jobs);
        const value = change(jobs, tx, now);
        if (JSON.stringify(jobs) !== before) tx.write(path, { jobs });
        return { retry: false, value } as const;
      });
      if (!result.retry) return result.value;
    }
  }

  enqueue(uid: string, request: ExportRequest, maxPending: number, ttl: number) {
    const encoded = JSON.stringify(request);
    const jobId = randomUUID();
    return this.edit(uid, (jobs, _tx, now) => {
      const existing = jobs.find(job => requestOf(job).operationId === request.operationId);
      if (existing) {
        if (existing.request !== encoded) throw new ApiError(409, "Operação já usada em outra exportação.");
        return existing;
      }
      const pending = jobs.filter(job => job.status === "queued" || job.status === "processing");
      if (pending.length >= maxPending || jobs.length >= jobLimit) {
        throw new ApiError(429, "A fila desta conta atingiu o limite temporário.");
      }
      const job: Job = {
        jobId, request: encoded, expiresAt: now + ttl, status: "queued",
        deadline: 0, attempt: "", warnings: [], chunks: 0, digest: "",
      };
      jobs.push(job);
      return job;
    }, request.scoreId);
  }

  // A transação da lixeira invalida as entregas em todas as instâncias.
  // A limpeza dos blocos pode prosseguir em transações menores.
  async retire(tx: Transaction, uid: string, scoreId?: string) {
    const path = userPath(uid) + "/jobQueues/exports";
    const raw = await tx.read(path);
    if (!raw) return [];
    const { jobs } = state.parse(raw);
    const retired: string[] = [];
    for (const job of jobs) {
      if (scoreId !== undefined && requestOf(job).scoreId !== scoreId) continue;
      job.expiresAt = 0;
      job.status = "cancelled";
      job.attempt = "";
      job.warnings = [];
      retired.push(job.jobId);
    }
    if (retired.length) tx.write(path, { jobs });
    return retired;
  }

  sweep(uid: string) {
    return this.edit(uid, () => undefined);
  }

  get(uid: string, jobId: string) {
    return this.edit(uid, jobs => jobs.find(job => job.jobId === jobId) ?? missing());
  }

  cancel(uid: string, jobId: string) {
    return this.edit(uid, (jobs, tx) => {
      const job = jobs.find(item => item.jobId === jobId) ?? missing();
      clear(tx, uid, job);
      job.status = "cancelled";
      job.attempt = "";
      job.deadline = 0;
      job.warnings = [];
      return job;
    });
  }

  claim(uid: string, timeout: number) {
    return this.edit(uid, (jobs, _tx, now) => {
      const active = jobs.find(item => item.status === "processing");
      if (active && active.deadline > now) return;
      // Após uma interrupção o trabalho vencido vem antes dos seguintes.
      const job = active ?? jobs.find(item => item.status === "queued");
      if (!job) return;
      job.status = "processing";
      job.attempt = randomUUID();
      job.deadline = Math.min(now + timeout, job.expiresAt);
      return job;
    });
  }

  async finish(uid: string, work: Job, warnings: string[],
    file?: { bytes: Uint8Array; filename: string; bundle: boolean },
  ) {
    const checksum = file ? digest(file.bytes) : "";
    await this.edit(uid, (jobs, tx, now) => {
      const job = jobs.find(item => item.jobId === work.jobId);
      // Uma conclusão tardia não substitui um cancelamento nem uma nova tentativa.
      if (!job || job.status !== "processing" || work.attempt !== job.attempt) return;
      const expired = now >= job.deadline;
      job.status = "failed";
      job.attempt = "";
      job.deadline = 0;
      job.warnings = expired ? ["Tempo de processamento esgotado."] : warnings;
      if (!file || expired) return;
      const { bytes } = file;
      job.filename = file.filename;
      job.bundle = file.bundle;
      job.chunks = Math.ceil(bytes.length / chunkBytes);
      job.digest = checksum;
      for (let i = 0; i < job.chunks; i++) {
        tx.write(chunkPath(uid, job.jobId, i), {
          bytes: Buffer.from(bytes.subarray(i * chunkBytes, (i + 1) * chunkBytes)),
          expiresAt: new Date(job.expiresAt),
        });
      }
      job.status = "ready";
    });
  }

  async download(uid: string, id: string) {
    const job = await this.get(uid, id);
    if (job.status !== "ready") throw new ApiError(409, "A entrega não está disponível.");
    const parts = await Promise.all(Array.from({ length: job.chunks },
      (_, i) => this.db.read(chunkPath(uid, id, i))));
    // O cancelamento também vale durante uma leitura demorada.
    const current = await this.get(uid, id);
    if (current.status !== "ready" || current.digest !== job.digest) missing();
    const buffers = parts.map(part => {
      const bytes = (part as { bytes?: unknown } | undefined)?.bytes;
      if (!(bytes instanceof Uint8Array) || bytes.length > chunkBytes) missing();
      return bytes;
    });
    const bytes = Buffer.concat(buffers);
    if (!bytes.length || digest(bytes) !== job.digest) missing();
    return { job, bytes };
  }
}
