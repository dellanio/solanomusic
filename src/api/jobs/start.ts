import { ApiError, type Scores, type Transaction } from "../scores";
import { defaults, parseRequest, prepareFile, validateScope, type Rendered, type Format, type JobOptions, type Renderer } from "./contracts";
import { artifactLimit, describe, fileInfo, jobLimit, JobStore, requestOf, type Job } from "./store";

export type { ExportRequest, Format, JobOptions, Renderer } from "./contracts";

const day = 24 * 60 * 60 * 1000;
const workers = 4;
const invalidTime = "Tempo de processamento esgotado.";

function bounded(value: number, maximum: number) {
  if (!Number.isSafeInteger(value) || value < 1 || value > maximum) {
    throw new RangeError("Limite da fila de exportação inválido.");
  }
  return value;
}

export class Download {
  constructor(readonly bytes: Uint8Array, readonly type: string, readonly filename: string) {}
}

export class Jobs {
  private readonly renderers: Partial<Record<Format, Renderer>>;
  private readonly now: () => number;
  private readonly ttl: number;
  private readonly timeout: number;
  private readonly maxPending: number;
  private readonly maxBytes: number;
  private readonly store: JobStore;
  private readonly waiting = new Set<string>();
  private readonly active = new Map<string, { id: string; controller: AbortController }>();
  private readonly running = new Set<string>();
  private readonly deferred = new Map<string, NodeJS.Timeout>();
  private readonly scan: JobOptions["scanQueues"];
  private readonly watch: JobOptions["watchQueue"];
  private cycle: NodeJS.Timeout | undefined;
  private closed = false;

  constructor(private readonly scores: Scores, options: JobOptions = {}) {
    this.now = options.now ?? Date.now;
    this.scan = options.scanQueues;
    this.watch = options.watchQueue;
    this.store = new JobStore(scores.db, this.now);
    this.renderers = { ...defaults, ...options.renderers };
    this.ttl = bounded(options.ttlMs ?? day, day);
    this.timeout = bounded(options.timeoutMs ?? 120_000, day);
    this.maxPending = bounded(options.maxPending ?? 8, jobLimit);
    this.maxBytes = bounded(options.maxBytes ?? artifactLimit, artifactLimit);
  }

  retire(tx: Transaction, uid: string, scoreId?: string) {
    return this.store.retire(tx, uid, scoreId);
  }

  async sweep(uid: string, retired: string[] = []) {
    const task = this.active.get(uid);
    if (task && retired.includes(task.id)) task.controller.abort();
    await this.store.sweep(uid);
  }

  async enqueue(uid: string, input: unknown) {
    const request = parseRequest(input);
    const renderer = this.renderers[request.format];
    if (!renderer) throw new ApiError(422, "Formato indisponível neste serviço.");
    const { project } = await this.scores.load(uid, request.scoreId, request.revisionId);
    validateScope(project, request);
    renderer.validate?.(project, request);
    const job = await this.store.enqueue(uid, request, this.maxPending, this.ttl);
    this.schedule(uid);
    return describe(job);
  }

  async status(uid: string, id: string) {
    const { job, blockedUntil } = await this.store.view(uid, id);
    if (job.status === "queued" || job.status === "processing") {
      if (!blockedUntil) this.schedule(uid);
      else if (!this.running.has(uid)) this.defer(uid, blockedUntil);
    }
    return describe(job);
  }

  async cancel(uid: string, id: string) {
    const job = await this.store.cancel(uid, id);
    const task = this.active.get(uid);
    if (task?.id === id) task.controller.abort();
    this.schedule(uid);
    return describe(job);
  }

  async download(uid: string, id: string) {
    const { job, bytes } = await this.store.download(uid, id);
    const { mime, name } = fileInfo(job);
    return new Download(bytes, mime, name);
  }

  // A primeira página vem ao abrir a API. Cada instância só lê oito
  // marcadores por página e não inicia uma nova busca com outra em curso.
  async start(cursor?: string) {
    if (this.closed || !this.scan) return;
    let next: string | undefined;
    try {
      const page = await this.scan(cursor, 8, this.now());
      for (const uid of page.owners.slice(0, 8)) this.schedule(uid);
      next = page.cursor;
    } catch {
      // Voltar ao início no ciclo seguinte. Nunca registrar a conta ou a obra.
    }
    if (!this.closed)
      this.cycle = setTimeout(() => void this.start(next), next ? 60_000 : 300_000).unref();
  }

  close() {
    this.closed = true;
    clearTimeout(this.cycle);
    for (const timer of this.deferred.values()) clearTimeout(timer);
    this.deferred.clear();
    this.waiting.clear();
    for (const task of this.active.values()) task.controller.abort();
  }

  // Os dados continuam na fila transacional se a memória de espera local
  // estiver ocupada. Uma nova página ou consulta reapresenta a conta.
  private schedule(uid: string) {
    if (this.closed || this.waiting.size >= 128) return;
    // Uma fila liberada por outra API invalida a espera pelo prazo antigo.
    clearTimeout(this.deferred.get(uid));
    this.deferred.delete(uid);
    this.waiting.add(uid);
    this.pump();
  }

  private defer(uid: string, until: number) {
    if (this.closed || this.deferred.size >= 128 || this.deferred.has(uid)) return;
    this.waiting.delete(uid);
    const timer = setTimeout(() => {
      this.deferred.delete(uid);
      this.schedule(uid);
    }, Math.max(10, until - this.now())).unref();
    this.deferred.set(uid, timer);
  }

  private pump() {
    for (const uid of this.waiting) {
      if (this.closed || this.running.size >= workers) break;
      if (this.running.has(uid)) continue;
      this.waiting.delete(uid);
      this.running.add(uid);
      void this.runNext(uid).catch(() => {
        // Não expor diagnósticos internos. A próxima consulta ou coleta
        // encontra a tentativa pelo identificador persistido.
      }).finally(() => {
        this.running.delete(uid);
        this.pump();
      });
    }
  }

  private async runNext(uid: string) {
    const work = await this.store.take(uid, this.timeout);
    if (!work) return;
    if ("blockedUntil" in work) {
      this.defer(uid, work.blockedUntil);
      return;
    }
    if (this.closed) return this.store.release(uid, work);
    const controller = new AbortController();
    this.active.set(uid, { id: work.jobId, controller });
    try {
      await this.render(uid, work, controller);
      // Uma consulta feita enquanto a conta processava não lhe dá
      // prioridade sobre as contas que ainda nem começaram.
      this.waiting.delete(uid);
      if (!this.closed) this.waiting.add(uid);
    } finally {
      this.active.delete(uid);
    }
  }

  private observe(uid: string, job: Job, controller: AbortController) {
    let done = false, timer: NodeJS.Timeout | undefined;
    const fallback = () => {
      if (done || timer || controller.signal.aborted) return;
      timer = setTimeout(async () => {
        try {
          const owns = await this.store.owns(uid, job);
          if (!done && !owns) controller.abort();
        } catch {
          // A transação final também rejeita uma tentativa invalidada.
        } finally {
          timer = undefined;
          fallback();
        }
      }, 1500).unref();
    };
    let unsubscribe: (() => void) | undefined;
    try {
      unsubscribe = this.watch?.(uid, data => {
        try {
          if (!done && !this.store.matches(data, job)) controller.abort();
        } catch { fallback(); }
      }, fallback);
    } catch { fallback(); }
    if (!unsubscribe) fallback();
    const stop = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      unsubscribe?.();
    };
    controller.signal.addEventListener("abort", stop, { once: true });
    return stop;
  }

  private async render(uid: string, job: Job, controller: AbortController) {
    const request = requestOf(job);
    const renderer = this.renderers[request.format];
    const { signal } = controller;
    const timer = setTimeout(() => controller.abort(), Math.max(0, job.deadline - this.now()));
    const stopped = new Promise<never>((_, reject) => {
      signal.addEventListener("abort", () => reject(new Error(invalidTime)), { once: true });
    });
    const stopWatching = this.observe(uid, job, controller);
    let settled: Promise<void> | undefined;
    let file: ReturnType<typeof prepareFile> | undefined;
    let warnings: string[] = [];
    let failure: NonNullable<Job["errorCode"]> = "render_failed";
    try {
      if (!renderer) throw new Error("Processador indisponível.");
      const work = async () => {
        // Nunca consultar a cabeça da obra. A leitura gera uma cópia só deste pedido.
        const { project } = await this.scores.load(uid, request.scoreId, request.revisionId);
        signal.throwIfAborted();
        return renderer(project, request, signal);
      };
      const execution = work();
      settled = execution.then(() => undefined, () => undefined);
      const output = await Promise.race([execution, stopped]);
      failure = "invalid_output";
      const result: Rendered = output instanceof Uint8Array ? { bytes: output } : output;
      if (!(result.bytes instanceof Uint8Array) || !result.bytes.length || result.bytes.length > this.maxBytes) {
        warnings = ["Arquivo vazio ou acima do limite de entrega."];
      } else {
        warnings = (result.warnings ?? []).slice(0, 8).map(text => text.slice(0, 240));
        file = prepareFile(request, job.jobId, result);
      }
    } catch {
      if (signal.aborted) failure = "timeout";
      warnings = [signal.aborted ? invalidTime : "Não foi possível gerar esta entrega."];
    } finally {
      stopWatching();
      clearTimeout(timer);
      // O sinal precede o fechamento do Chromium ou o término da thread.
      // Não ceder a vez durante essa limpeza, limitada pelo prazo original.
      if (signal.aborted && settled && this.now() < job.deadline) {
        let limit: NodeJS.Timeout | undefined;
        await Promise.race([settled, new Promise<void>(resolve => {
          limit = setTimeout(resolve, Math.max(0, job.deadline - this.now())).unref();
        })]);
        clearTimeout(limit);
      }
    }
    if (this.closed) return this.store.release(uid, job);
    await this.store.finish(uid, job, warnings, file, failure);
  }
}
