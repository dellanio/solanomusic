import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { ApiError, assembleBlocks, chunkBytes, userPath, authorizeRevision, type Documents, type Transaction } from "../scores";
import { media, parseRequest, requestLimit, type ExportRequest } from "./contracts";

export const artifactLimit = 8 * 1024 * 1024;
export const jobLimit = 24;
const maxChunks = Math.ceil(artifactLimit / chunkBytes);
const time = z.number().int().nonnegative().safe();
const row = z.object({
  jobId: z.string().uuid(),
  request: z.string().max(requestLimit),
  signature: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  attempts: z.number().int().min(0).max(2).optional(),
  errorCode: z.enum(["timeout", "render_failed", "invalid_output", "interrupted"]).optional(),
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
const state = z.object({
  jobs: z.array(row).max(jobLimit),
  // Uma tentativa cancelada pode ainda estar terminando o processo de áudio.
  draining: z.object({ attempt: z.string().uuid(), until: time }).optional(),
  nextAt: time.optional(),
}).strict();
type Queue = z.infer<typeof state>;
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

// Retirar detalhes de mixagem do registro terminal. A assinatura continua
// permitindo distinguir uma repetição de uma mudança de intenção.
function seal(job: Job) {
  if (!job.signature) {
    job.signature = digest(Buffer.from(job.request));
    job.request = JSON.stringify({ ...requestOf(job), options: {} });
  }
  job.attempt = "";
  job.deadline = 0;
  delete job.attempts;
}

function interrupt(queue: Queue, job: Job, now: number) {
  if (job.status === "processing" && job.attempt && job.deadline > now)
    queue.draining = { attempt: job.attempt, until: job.deadline };
  job.status = "cancelled";
  delete job.errorCode;
  job.warnings = [];
  seal(job);
}

function persist(tx: Transaction, path: string, queue: Queue) {
  const { jobs, draining } = queue;
  if (!jobs.length && !draining && tx.remove) {
    tx.remove(path);
    return;
  }
  const active = jobs.find(j => j.status === "processing");
  const next = draining?.until ?? active?.deadline ?? (jobs.some(j => j.status === "queued") ? 0 : Infinity);
  queue.nextAt = Math.min(next, ...jobs.map(j => j.expiresAt), Number.MAX_SAFE_INTEGER);
  tx.write(path, queue);
}

function queuePath(uid: string) {
  return userPath(uid) + "/jobQueues/exports";
}

// Um documento pequeno por titular ordena a fila e arbitra a posse da execução
// entre instâncias. Os dados binários ficam fora do documento de estado.
export class JobStore {
  constructor(private readonly db: Documents, private readonly now: () => number) {}

  private async edit<T>(uid: string, change: (queue: Queue, tx: Transaction, now: number) => T,
    access?: ExportRequest | string): Promise<T> {
    const path = queuePath(uid);
    // Até 24 entregas vencidas, uma por transação, e uma tentativa final.
    for (let pass = 0; pass <= jobLimit; pass++) {
      const result = await this.db.atomic(async tx => {
        const raw = await tx.read(path);
        const queue: Queue = raw ? state.parse(raw) : { jobs: [] };
        const { jobs } = queue;
        const now = this.now();
        const before = JSON.stringify(queue);
        if (queue.draining && queue.draining.until <= now) delete queue.draining;
        const expired = jobs.findIndex(job => job.expiresAt <= now);
        if (expired >= 0) {
          clear(tx, uid, jobs.splice(expired, 1)[0]!);
          persist(tx, path, queue);
          return { retry: true } as const;
        }
        if (typeof access === "string") {
          const job = jobs.find(item => item.jobId === access);
          if (job?.status === "ready") {
            const { scoreId, revisionId } = requestOf(job);
            try {
              await authorizeRevision(tx, uid, scoreId, revisionId, now);
            } catch (error) {
              if (!(error instanceof ApiError) || error.status !== 404) throw error;
              clear(tx, uid, job);
              jobs.splice(jobs.indexOf(job), 1);
              persist(tx, path, queue);
              return { retry: true } as const;
            }
          }
        } else if (access) {
          await authorizeRevision(tx, uid, access.scoreId, access.revisionId, now);
        }
        const value = change(queue, tx, now);
        if (JSON.stringify(queue) !== before || (raw && queue.nextAt === undefined))
          persist(tx, path, queue);
        return { retry: false, value } as const;
      });
      if (!result.retry) return result.value;
    }
    throw new ApiError(503, "A coleta da fila está em andamento. Tente novamente.");
  }

  enqueue(uid: string, request: ExportRequest, maxPending: number, ttl: number) {
    const encoded = JSON.stringify(request);
    const signature = digest(Buffer.from(encoded));
    const jobId = randomUUID();
    return this.edit(uid, ({ jobs }, _tx, now) => {
      const existing = jobs.find(job => requestOf(job).operationId === request.operationId);
      if (existing) {
        const same = existing.signature ? existing.signature === signature : existing.request === encoded;
        if (!same) throw new ApiError(409, "Operação já usada em outra exportação.");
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
    }, request);
  }

  async retire(tx: Transaction, uid: string, scoreId?: string) {
    const path = queuePath(uid);
    const raw = await tx.read(path);
    if (!raw) return [];
    const queue = state.parse(raw);
    const retired: string[] = [];
    for (const job of queue.jobs) {
      if (scoreId !== undefined && requestOf(job).scoreId !== scoreId) continue;
      interrupt(queue, job, this.now());
      job.expiresAt = 0;
      retired.push(job.jobId);
    }
    if (retired.length) persist(tx, path, queue);
    return retired;
  }

  sweep(uid: string) {
    return this.edit(uid, () => undefined);
  }

  view(uid: string, jobId: string) {
    return this.edit(uid, ({ jobs, draining }, _tx, now) => {
      const job = jobs.find(item => item.jobId === jobId) ?? missing();
      const active = jobs.find(item => item.status === "processing");
      const until = draining?.until ?? active?.deadline ?? 0;
      return { job, blockedUntil: until > now ? until : 0 };
    }, jobId);
  }

  async get(uid: string, jobId: string) {
    return (await this.view(uid, jobId)).job;
  }

  cancel(uid: string, jobId: string) {
    return this.edit(uid, (queue, tx, now) => {
      const job = queue.jobs.find(item => item.jobId === jobId) ?? missing();
      clear(tx, uid, job);
      interrupt(queue, job, now);
      return job;
    });
  }

  async claim(uid: string, timeout: number) {
    const claim = await this.take(uid, timeout);
    if (claim && "jobId" in claim) return claim;
  }

  take(uid: string, timeout: number): Promise<Job | { blockedUntil: number } | undefined> {
    return this.edit(uid, ({ jobs, draining }, _tx, now) => {
      if (draining) return { blockedUntil: draining.until };
      let active = jobs.find(item => item.status === "processing");
      if (active && active.deadline > now) return { blockedUntil: active.deadline };
      if (active && (active.attempts ?? 1) >= 2) {
        active.status = "failed";
        active.errorCode = "interrupted";
        active.warnings = ["O processamento foi interrompido duas vezes. Faça um novo pedido."];
        seal(active);
        active = undefined;
      }
      const job = active ?? jobs.find(item => item.status === "queued");
      if (!job) return;
      job.attempts = active ? 2 : 1;
      job.status = "processing";
      job.attempt = randomUUID();
      job.deadline = Math.min(now + timeout, job.expiresAt);
      return job;
    });
  }

  async owns(uid: string, work: Job) {
    return this.matches(await this.db.read(queuePath(uid)), work);
  }

  matches(raw: unknown, work: Job) {
    if (!raw) return false;
    return state.parse(raw).jobs.some(job => job.jobId === work.jobId &&
      job.status === "processing" && job.attempt === work.attempt && job.deadline > this.now());
  }

  release(uid: string, work: Job) {
    return this.edit(uid, queue => {
      if (queue.draining?.attempt === work.attempt) delete queue.draining;
      const job = queue.jobs.find(item => item.jobId === work.jobId);
      if (job?.status !== "processing" || job.attempt !== work.attempt) return;
      job.status = "queued";
      job.deadline = 0;
      job.attempt = "";
      delete job.attempts;
    });
  }

  async finish(uid: string, work: Job, warnings: string[],
    file?: { bytes: Uint8Array; filename: string; bundle: boolean },
    failure: NonNullable<Job["errorCode"]> = "render_failed",
  ) {
    const checksum = file ? digest(file.bytes) : "";
    await this.edit(uid, (queue, tx, now) => {
      if (queue.draining?.attempt === work.attempt) delete queue.draining;
      const job = queue.jobs.find(item => item.jobId === work.jobId);
      // Uma conclusão tardia não substitui um cancelamento nem uma nova tentativa.
      if (!job || job.status !== "processing" || work.attempt !== job.attempt) return;
      const expired = now >= job.deadline;
      job.status = "failed";
      seal(job);
      job.warnings = expired ? ["Tempo de processamento esgotado."] : warnings;
      if (!file || expired) {
        job.errorCode = expired ? "timeout" : failure;
        return;
      }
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
    if (current.status !== "ready" || current.digest !== job.digest || current.chunks !== job.chunks) missing();
    const bytes = assembleBlocks(parts);
    if (!bytes || digest(bytes) !== job.digest) {
      // O pedido permanece idempotente, mas uma entrega danificada deixa de
      // anunciar download. Nunca alterar um cancelamento ou outra tentativa.
      await this.edit(uid, ({ jobs }, tx) => {
        const damaged = jobs.find(item => item.jobId === id);
        if (damaged?.status !== "ready" || damaged.digest !== job.digest || damaged.chunks !== job.chunks) return;
        clear(tx, uid, damaged);
        damaged.status = "failed";
        damaged.errorCode = "invalid_output";
        damaged.warnings = ["Falha de integridade na cópia temporária. Faça um novo pedido de exportação."];
      }, id);
      missing();
    }
    if (this.now() >= current.expiresAt) missing();
    return { job, bytes };
  }
}
