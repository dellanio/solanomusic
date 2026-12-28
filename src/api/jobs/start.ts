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

  constructor(private readonly scores: Scores, options: JobOptions = {}) {
    this.now = options.now ?? Date.now;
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
    const job = await this.store.get(uid, id);
    if (job.status === "queued" || job.status === "processing") this.schedule(uid);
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

  // A fila de dados é persistida. Aqui ficam apenas UIDs e sinais de interrupção locais.
  private schedule(uid: string) {
    this.waiting.add(uid);
    this.pump();
  }

  private pump() {
    for (const uid of this.waiting) {
      if (this.running.size >= workers) break;
      if (this.running.has(uid)) continue;
      this.waiting.delete(uid);
      this.running.add(uid);
      void this.runNext(uid).catch(() => {
        // Na indisponibilidade do banco, uma consulta posterior retoma a tentativa.
        // O erro interno pode conter dados da obra e não é enviado ao cliente.
      }).finally(() => {
        this.running.delete(uid);
        this.pump();
      });
    }
  }

  private async runNext(uid: string) {
    const work = await this.store.claim(uid, this.timeout);
    if (!work) return;
    const controller = new AbortController();
    this.active.set(uid, { id: work.jobId, controller });
    try {
      await this.render(uid, work, controller);
      // Alternar contas quando há mais pedidos que processadores locais.
      this.waiting.add(uid);
    } finally {
      this.active.delete(uid);
    }
  }

  private async render(uid: string, job: Job, controller: AbortController) {
    const request = requestOf(job);
    const renderer = this.renderers[request.format];
    const { signal } = controller;
    const timer = setTimeout(() => controller.abort(), Math.max(0, job.deadline - this.now()));
    const stopped = new Promise<never>((_, reject) => {
      signal.addEventListener("abort", () => reject(new Error(invalidTime)), { once: true });
    });
    let file: ReturnType<typeof prepareFile> | undefined;
    let warnings: string[] = [];
    try {
      if (!renderer) throw new Error("Processador indisponível.");
      const work = async () => {
        // Nunca consultar a cabeça da obra. A leitura gera uma cópia só deste pedido.
        const { project } = await this.scores.load(uid, request.scoreId, request.revisionId);
        signal.throwIfAborted();
        return renderer(project, request, signal);
      };
      const output = await Promise.race([work(), stopped]);
      const result: Rendered = output instanceof Uint8Array ? { bytes: output } : output;
      if (!(result.bytes instanceof Uint8Array) || !result.bytes.length || result.bytes.length > this.maxBytes) {
        warnings = ["Arquivo vazio ou acima do limite de entrega."];
      } else {
        warnings = (result.warnings ?? []).slice(0, 8).map(text => text.slice(0, 240));
        file = prepareFile(request, job.jobId, result);
      }
    } catch {
      warnings = [signal.aborted ? invalidTime : "Não foi possível gerar esta entrega."];
    } finally {
      clearTimeout(timer);
    }
    await this.store.finish(uid, job, warnings, file);
  }
}
