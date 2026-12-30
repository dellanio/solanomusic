import { gzipSync } from "fflate";
import { volumes } from "./portability";
import type { DraftStore } from "../drafts";
import { z } from "zod";
import { parseProject, type Project } from "../../core/archive";
import { identifier } from "../../core/model";
import { cardFor, cardSchema, placement, type LibraryItem, type Placement } from "../../core/library";

export function configFrom(env: Record<string, unknown>) {
  const value = (key: string) => (typeof env[key] === "string" ? (env[key] as string).trim() : "");
  const firebase = {
    apiKey: value("VITE_FIREBASE_API_KEY"),
    projectId: value("VITE_FIREBASE_PROJECT_ID"),
    authDomain: value("VITE_FIREBASE_AUTH_DOMAIN"),
    appId: value("VITE_FIREBASE_APP_ID"),
  };
  if (!Object.values(firebase).every(Boolean)) return null;
  const emulator = value("VITE_FIREBASE_AUTH_EMULATOR_HOST");
  try {
    const remote = new URL(value("VITE_API_URL"));
    if (remote.username || remote.password || remote.search || remote.hash) return null;
    const loopback = ["127.0.0.1", "localhost"];
    if (
      emulator &&
      (!/^127\.0\.0\.1:\d+$/.test(emulator) ||
        !firebase.projectId.startsWith("demo-") ||
        !loopback.includes(remote.hostname) ||
        !loopback.includes(globalThis.location?.hostname))
    )
      return null;
    if (!emulator && remote.protocol !== "https:") return null;
    if (!["http:", "https:"].includes(remote.protocol)) return null;
    return {
      firebase,
      url: remote.href.replace(/\/$/, ""),
      driveId: value("VITE_GOOGLE_DRIVE_CLIENT_ID"),
      picker: { key: value("VITE_GOOGLE_PICKER_API_KEY"), appId: value("VITE_GOOGLE_PICKER_APP_ID") },
      emulator,
    };
  } catch {
    return null;
  }
}
export type Config = NonNullable<ReturnType<typeof configFrom>>;
const receipt = z.object({ revision: z.number().int().positive(), updated: z.number().nonnegative() });
const revision = receipt.extend({
  title: z.string(),
  name: z.string().min(1).max(80).optional(),
  checkpoint: z.enum(["structure", "restore", "drive", "import"]).optional(),
  restoredFrom: z.number().int().positive().optional(),
});
const item = revision.extend({ id: identifier });
const trashed = item.extend({
  trashId: identifier,
  deletedAt: z.number().int().nonnegative().safe(),
  expiresAt: z.number().int().positive().safe(),
});
export type TrashItem = z.infer<typeof trashed>;
export type ScoreItem = z.infer<typeof item>;
export type Revision = z.infer<typeof revision>;
export type Remote = { project: Project; revision: number; updated: number };
export type Write = { project: Project; base: number; operationId: string };
export class ApiFailure extends Error {
  constructor(public status: number) {
    super(
      (
        {
          401: "Sessão expirada. Entre novamente para sincronizar.",
          403: "O acesso à biblioteca foi recusado.",
          404: "Essa partitura não foi encontrada na conta.",
          409: "Há uma revisão mais recente. Compare as duas versões.",
          413: "O projeto excede o limite da biblioteca. Exporte uma cópia .solano.",
          400: "Não foi possível validar esta revisão.",
          422: "Confira o formato e as opções da exportação.",
          423: "Encerramento iniciado. Confirme novamente na seção Conta para concluir a remoção.",
          428: "Entre novamente pela mesma conta Google para confirmar.",
          429: "A fila da conta está cheia. Tente novamente mais tarde.",
          502: "O servidor entregou uma resposta incompatível.",
        } as Record<number, string>
      )[status] ?? "Sem resposta da biblioteca. Tente sincronizar novamente.",
    );
  }
}
const writeReceipt = receipt.extend({ restoredFrom: revision.shape.restoredFrom });

// A renomeação e as restaurações também recebem confirmações fora da fila
// de rascunhos. Os recibos antigos de restauração não indicavam a origem.
function confirmWrite(value: unknown, base: number, from?: number) {
  const result = writeReceipt.safeParse(value);
  if (!result.success || result.data.revision !== base + 1 ||
      (result.data.restoredFrom !== undefined && result.data.restoredFrom !== from))
    throw new ApiFailure(502);
  return { revision: result.data.revision, updated: result.data.updated };
}

const damage = z.object({ code: z.literal("revision_damaged"), revision: z.number().int().positive().safe() });
export class DamagedRevision extends ApiFailure {
  readonly code = "revision_damaged";
  constructor(readonly revision: number) {
    super(500);
    this.message = "Revisão " + revision + " danificada. Confira as versões anteriores na biblioteca.";
  }
}

const path = (id: string) => "/scores/" + encodeURIComponent(identifier.parse(id));
const jobPath = (id: string) => "/jobs/" + z.string().uuid().parse(id);

// O limite vale também se o servidor omitir o tamanho ou entregar em blocos.
async function limitedBytes(response: Response, limit: number) {
  const header = response.headers.get("Content-Length");
  const size = header === null ? undefined : Number(header);
  if (!response.body || (size !== undefined && (!Number.isSafeInteger(size) || size < 1 || size > limit))) {
    await response.body?.cancel();
    throw new ApiFailure(502);
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > (size ?? limit)) {
        await reader.cancel();
        throw new ApiFailure(502);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (!total || (size !== undefined && size !== total)) throw new ApiFailure(502);
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

function jobReceipt(expected: number) {
  return async (response: Response): Promise<unknown> => {
    if (response.status !== expected || !/^application\/json(?:\s*;|$)/i.test(response.headers.get("Content-Type") ?? "")) {
      await response.body?.cancel();
      throw new ApiFailure(502);
    }
    const bytes = await limitedBytes(response, 32 * 1024);
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  };
}

export class CloudApi {
  private controller = new AbortController();
  constructor(
    private url: string,
    private token: (renew: boolean) => Promise<string>,
  ) {}
  dispose() {
    this.controller.abort();
  }
  private async exchange<T>(
    endpoint: string, method: "GET" | "POST" | "DELETE", payload: object | undefined,
    read: (response: Response) => Promise<T>, interrupt?: AbortSignal,
  ): Promise<T> {
    const session = this.controller.signal;
    const json = payload ? JSON.stringify(payload) : null;
    // A mesma sequência é reenviada se a autenticação precisar ser renovada.
    let body: BodyInit | null = json;
    if (json && endpoint.endsWith("/revisions") && json.length >= 512 * 1024) {
      body = typeof CompressionStream === "function"
        ? await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer()
        : new Uint8Array(gzipSync(new TextEncoder().encode(json), { level: 1 }));
    }
    const check = () => {
      if (session.aborted) throw new ApiFailure(401);
      interrupt?.throwIfAborted();
    };
    for (const renew of [false, true]) {
      check();
      const jwt = await this.token(renew);
      check();
      if (!jwt) throw new ApiFailure(401);
      const timeout = new AbortController();
      const cancel = () => timeout.abort();
      const timer = setTimeout(cancel, 25_000);
      session.addEventListener("abort", cancel, { once: true });
      interrupt?.addEventListener("abort", cancel, { once: true });
      try {
        const response = await fetch(this.url + endpoint, {
          method,
          headers: {
            Authorization: "Bearer " + jwt,
            ...(body ? { "Content-Type": "application/json" } : {}),
            ...(body && typeof body !== "string" ? { "Content-Encoding": "gzip" } : {}),
          },
          body,
          cache: "no-store",
          credentials: "omit",
          redirect: "error",
          signal: timeout.signal,
        });
        check();
        if (!response.ok) {
          if (response.status === 500 && method === "GET" && endpoint.startsWith("/scores/")) {
            // Uma falha genérica de servidor ou sessão não justifica recuar
            // no histórico. Ignorar qualquer mensagem textual da resposta.
            const detail = await limitedBytes(response, 4096).then(bytes =>
              damage.safeParse(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes))),
            ).catch(() => undefined);
            check();
            if (detail?.success) throw new DamagedRevision(detail.data.revision);
            throw new ApiFailure(500);
          }
          await response.body?.cancel();
          if (response.status === 401 && !renew) continue;
          throw new ApiFailure(response.status);
        }
        const data = await read(response);
        check();
        return data;
      } catch (err) {
        check();
        throw err instanceof ApiFailure ? err : new ApiFailure(0);
      } finally {
        clearTimeout(timer);
        session.removeEventListener("abort", cancel);
        interrupt?.removeEventListener("abort", cancel);
      }
    }
    throw new ApiFailure(401);
  }
  private request(endpoint: string, payload?: object) {
    return this.exchange<unknown>(endpoint, payload ? "POST" : "GET", payload, response => response.json());
  }
  submitExport(request: object) {
    return this.exchange("/exports", "POST", request, jobReceipt(202));
  }
  exportStatus(jobId: string, signal: AbortSignal) {
    return this.exchange(jobPath(jobId), "GET", undefined, jobReceipt(200), signal);
  }
  cancelExport(jobId: string) {
    return this.exchange(jobPath(jobId), "DELETE", undefined, jobReceipt(200));
  }
  downloadExport(jobId: string, name: string, mime: string, signal: AbortSignal) {
    return this.exchange(jobPath(jobId) + "/download", "GET", undefined, async response => {
      if (response.status !== 200 || response.headers.get("Content-Type") !== mime ||
          response.headers.get("Content-Disposition") !== 'attachment; filename="' + name + '"') {
        await response.body?.cancel();
        throw new ApiFailure(502);
      }
      return limitedBytes(response, 8 * 1024 * 1024);
    }, signal);
  }
  async account() {
    return z.object({
      id: z.string().min(1).max(128), email: z.string().max(512), provider: z.literal("google.com"),
    }).parse(await this.request("/account"));
  }
  dataVolumes(store: DraftStore, limit?: number) {
    return volumes(this, store, limit);
  }
  async closeAccount(confirm: string) {
    const result = await this.request("/account/close", { confirm });
    if (!z.object({ closed: z.literal(true) }).safeParse(result).success) throw new ApiFailure(502);
  }
  async list(): Promise<LibraryItem[]> {
    const listed = item.extend({ card: cardSchema.optional(), damaged: z.literal(true).optional() });
    const { scores } = z.object({ scores: z.array(listed) }).parse(await this.request("/scores"));
    const results: LibraryItem[] = [];
    for (const value of scores) {
      if (value.damaged) {
        // A ficha de uma obra legada depende do conteúdo. Mantê-la
        // pesquisável pelo título sem inventar detalhes da partitura.
        results.push({ ...value, card: {
          version: 0, folder: "", tags: [], favorite: false, composer: "", arranger: "",
          instruments: [], bars: 0, meter: "", thumbnail: [],
        } });
      } else {
        const card = value.card ?? cardFor((await this.read(value.id, value.revision)).project);
        results.push({ ...value, card });
      }
    }
    return results;
  }
  async organize(value: LibraryItem, fields: Placement) {
    const result = item.extend({ card: cardSchema }).parse(await this.request(path(value.id) + "/organize", {
      ...placement.parse(fields), base: value.revision, version: value.card.version,
    }));
    if (result.id !== value.id || result.revision !== value.revision) throw new ApiFailure(502);
    return result;
  }
  async trashList() {
    return z.object({ scores: z.array(trashed) }).parse(await this.request("/trash")).scores;
  }
  async moveToTrash(score: ScoreItem, operationId: string) {
    const result = trashed.parse(await this.request(path(score.id) + "/trash", {
      operationId, base: score.revision,
    }));
    if (result.id !== score.id || result.revision !== score.revision) throw new ApiFailure(502);
    return result;
  }
  async restoreTrash(score: TrashItem, operationId: string) {
    const result = item.parse(await this.request(path(score.id) + "/recover", {
      operationId, base: score.revision, trashId: score.trashId,
    }));
    if (result.id !== score.id || result.revision !== score.revision) throw new ApiFailure(502);
    return result;
  }
  async discardTrash(score: TrashItem, confirm: string) {
    const result = await this.request(path(score.id) + "/discard", {
      confirm, base: score.revision, trashId: score.trashId,
    });
    if (!z.object({ discarded: z.literal(true), id: z.literal(score.id) }).safeParse(result).success)
      throw new ApiFailure(502);
  }
  async read(id: string, n?: number): Promise<Remote> {
    const result = receipt
      .extend({ project: z.unknown() })
      .parse(await this.request(path(id) + (n ? "/revisions/" + n : "")));
    const project = parseProject(result.project);
    if (project.score.id !== id || (n && result.revision !== n))
      throw new Error("A revisão recebida é incompatível com esta partitura.");
    return { ...result, project };
  }
  async history(id: string) {
    return z
      .object({ revisions: z.array(revision) })
      .parse(await this.request(path(id) + "/revisions"))
      .revisions.sort((a, b) => b.revision - a.revision);
  }
  async lastGood(id: string, before: number): Promise<Remote | null> {
    // Conferir o próprio arquivo em ordem decrescente. O índice pode
    // continuar íntegro mesmo quando faltam partes da revisão.
    for (const row of await this.history(id)) {
      if (row.revision >= before) continue;
      try {
        return await this.read(id, row.revision);
      } catch (error) {
        if (!(error instanceof DamagedRevision && error.revision === row.revision)) throw error;
      }
    }
    return null;
  }
  async beforeImport(id: string, base: number) {
    const result = revision.parse(await this.request(path(id) + "/checkpoint", { base }));
    if (result.revision !== base || result.checkpoint !== "import") throw new ApiFailure(502);
  }
  async nameRevision(id: string, row: Revision, base: number, label: string) {
    const result = revision.parse(await this.request(path(id) + "/name", {
      base, revision: row.revision, previous: row.name ?? "", label,
    }));
    if (result.revision !== row.revision || (result.name ?? "") !== label.trim()) throw new ApiFailure(502);
    return result;
  }
  async append({ project, operationId, base }: Write) {
    return confirmWrite(
      await this.request(path(project.score.id) + "/revisions", { project, base, operationId }), base,
    );
  }
  async restoreDrive({ project, base, operationId }: Write) {
    return confirmWrite(await this.request(path(project.score.id) + "/revisions", {
      project, base, operationId, origin: "drive",
    }), base);
  }
  async restore(id: string, from: number, base: number, operationId: string) {
    return confirmWrite(await this.request(path(id) + "/restore", { from, base, operationId }), base, from);
  }
}

export function barCount(project: Project) {
  const count = project.score.parts[0]!.measures.length;
  return count + (count === 1 ? " compasso" : " compassos");
}

export function credits(project: Project) {
  const { composer, arranger } = project.layouts;
  return barCount(project) + " · Composição " + (composer?.trim() || "não informada") +
    (arranger?.trim() ? " · Arranjo " + arranger : "");
}

export function patchSummary(a: Project, b: Project, source = "no aparelho") {
  const changes = [];
  if (a.score.title !== b.score.title) changes.push("título");
  if (JSON.stringify(a.instruments) !== JSON.stringify(b.instruments)) changes.push("instrumento");
  const { composer: ca, arranger: aa, ...la } = a.layouts;
  const { composer: cb, arranger: ab, ...lb } = b.layouts;
  if (ca !== cb || aa !== ab) changes.push("autoria");
  if (barCount(a) !== barCount(b)) changes.push(barCount(a) + " " + source + " e " + barCount(b) + " na conta");
  if (JSON.stringify(la) !== JSON.stringify(lb)) changes.push("página ou andamento");
  const parts = new Set([...a.score.parts, ...b.score.parts].map(p=>p.id));
  for (const id of parts) {
    const left = a.score.parts.find(p=>p.id===id);
    const right = b.score.parts.find(p=>p.id===id);
    const inst = right ? b.instruments.find(i=>i.id===right.instrumentId) :
      a.instruments.find(i=>i.id===left?.instrumentId);
    if (!left || !right) {
      changes.push((inst?.name??"Parte")+(right?" incluída":" removida"));
      continue;
    }
    const x=[left,...(left.staves??[])], y=[right,...(right.staves??[])];
    const bars=new Set<number>();
    for(let s=0;s<Math.max(x.length,y.length);s++) {
      const before=x[s]?.measures??[], after=y[s]?.measures??[];
      for(let i=0;i<Math.max(before.length,after.length);i++)
        if(JSON.stringify(before[i])!==JSON.stringify(after[i])) bars.add(i+1);
    }
    if (bars.size) changes.push((parts.size>1?(inst?.name??"Parte")+" · ":"")+
      "compassos "+[...bars].sort((a,b)=>a-b).slice(0,12).join(", ")+(bars.size>12?" e mais "+(bars.size-12):""));
  }
  return changes.length ? "Diferenças em " + changes.join(" · ") + "." : "O conteúdo musical coincide.";
}
