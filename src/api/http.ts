import { Trash } from "./trash";
import { Accounts, accountInfo, type Identity } from "./account";
import { createServer, type IncomingMessage } from "node:http";
import { promisify } from "node:util";
import { gunzip } from "node:zlib";
import { maxProjectBytes } from "../core/archive";
import { Download, Jobs, type JobOptions } from "./jobs/start";
import { requestLimit } from "./jobs/contracts";
import { ApiError, assertOpen, DamagedRevision, type Scores } from "./scores";

type VerifyToken = (token: string) => Promise<Identity>;

export function configuration(env: NodeJS.ProcessEnv) {
  const projectId = env.GOOGLE_CLOUD_PROJECT || env.GCLOUD_PROJECT;
  if (!projectId) throw new Error("Defina GOOGLE_CLOUD_PROJECT.");
  const origins = env.ALLOWED_ORIGINS?.split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!origins?.length) throw new Error("Defina ALLOWED_ORIGINS.");
  for (const origin of origins) {
    const u = new URL(origin);
    const local = u.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
    if (u.origin !== origin || (!local && u.protocol !== "https:"))
      throw new Error("Origem não permitida.");
  }
  const mocks = [env.FIREBASE_AUTH_EMULATOR_HOST, env.FIRESTORE_EMULATOR_HOST];
  const emulating = mocks.some(Boolean);
  if (
    emulating &&
    (env.K_SERVICE ||
      env.NODE_ENV === "production" ||
      !projectId.startsWith("demo-") ||
      !mocks.every((host) => host && /^(?:127\.0\.0\.1|localhost):[0-9]{1,5}$/.test(host)))
  ) {
    throw new Error("Emuladores exigem projeto demo e os dois serviços locais.");
  }
  const port = Number(env.PORT ?? (emulating ? 8800 : 8080));
  if (!Number.isInteger(port) || port <= 0 || port > 65535) throw new Error("PORT inválida.");
  return { projectId, origins, port, host: emulating ? "127.0.0.1" : "0.0.0.0" };
}

const invalidSession = new Set([
  "auth/argument-error",
  "auth/invalid-id-token",
  "auth/id-token-expired",
  "auth/id-token-revoked",
  "auth/user-disabled",
  "auth/user-not-found",
  "auth/tenant-id-mismatch",
]);

async function authenticate(req: IncomingMessage, verify: VerifyToken) {
  const token = /^Bearer ([^\s,]+)$/i.exec(req.headers.authorization ?? "")?.[1];
  const denied = new ApiError(401, "Entre com Google para continuar.");
  if (!token) throw denied;
  const user = await verify(token).catch((error: unknown) => {
    // Falhas de infraestrutura também impedem o acesso, mas não encerram uma sessão válida.
    if (error && typeof error === "object" && "code" in error && invalidSession.has(String(error.code)))
      throw denied;
    throw error;
  });
  if (!user.uid || user.firebase?.sign_in_provider !== "google.com") throw denied;
  return user;
}

const unpack = promisify(gunzip);
const envelopeBytes = 4096;
async function jsonBody(
  req: IncomingMessage, limit = 8 * 1024 * 1024 + envelopeBytes, revision = false,
) {
  const encoding = req.headers["content-encoding"]?.trim().toLowerCase() ?? "identity";
  if (encoding !== "identity" && !(revision && encoding === "gzip"))
    throw new ApiError(415, "Codificação incompatível com este recurso.");
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] ?? ""))
    throw new ApiError(415, "Envie dados em JSON.");
  const tooBig = new ApiError(413, limit === requestLimit
    ? "Limite de 16 KiB por pedido de exportação." : "Limite de 8 MiB por projeto.");
  if (Number(req.headers["content-length"]) > limit) throw tooBig;
  const parts: Buffer[] = [];
  let total = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    total += chunk.length;
    if (total > limit) throw tooBig;
    parts.push(chunk);
  }
  try {
    const bytes = Buffer.concat(parts);
    const data = encoding === "gzip"
      ? await unpack(bytes, { maxOutputLength: maxProjectBytes + envelopeBytes })
      : bytes;
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(data)) as unknown;
  } catch (err) {
    if (err instanceof Error && "code" in err && err.code === "ERR_BUFFER_TOO_LARGE")
      throw new ApiError(413, "O projeto expandido ultrapassa 16 MiB.");
    throw new ApiError(400, "JSON inválido.");
  }
}

async function route(req: IncomingMessage, store: Scores, verify: VerifyToken, jobs: Jobs, trash: Trash, accounts: Accounts) {
  const { method, url } = req;
  if (method === "GET" && url === "/healthz") return { ok: true };
  const user = await authenticate(req, verify);
  const uid = user.uid;
  if (method === "POST" && url === "/account/close")
    return accounts.close(user, await jsonBody(req, requestLimit));
  await assertOpen(store.db, uid);
  if (method === "GET" && url === "/account") return accountInfo(user);
  if (method === "POST" && url === "/exports") return jobs.enqueue(uid, await jsonBody(req, requestLimit));
  const job = /^\/jobs\/([a-f0-9-]{36})(\/download)?$/.exec(url ?? "");
  if (job) {
    const id = job[1]!;
    if (method === "GET") return job[2] ? jobs.download(uid, id) : jobs.status(uid, id);
    if (method === "DELETE" && !job[2]) return jobs.cancel(uid, id);
  }
  if (method === "GET" && url === "/scores") return { scores: await trash.library(uid) };
  if (method === "GET" && url === "/trash") return { scores: await trash.list(uid) };
  const match = /^\/scores\/([^/?#]+)(?:\/(restore|revisions|trash|recover|discard|name|organize|checkpoint)(?:\/([1-9][0-9]*))?)?$/.exec(url ?? "");
  if (match) {
    const [, raw, action, n] = match;
    let id: string;
    try {
      id = decodeURIComponent(raw!);
    } catch {
      throw new ApiError(400, "Identificador inválido.");
    }
    if (method === "POST" && !n && (action === "trash" || action === "recover"))
      return trash.change(uid, id, action, await jsonBody(req, requestLimit));
    if (method === "POST" && !n && action === "organize")
      return store.organize(uid, id, await jsonBody(req, requestLimit));
    if (method === "POST" && !n && action === "checkpoint")
      return store.checkpoint(uid, id, await jsonBody(req, requestLimit));
    if (method === "POST" && !n && action === "name")
      return store.name(uid, id, await jsonBody(req, requestLimit));
    if (method === "POST" && !n && action === "discard")
      return trash.discard(uid, id, await jsonBody(req, requestLimit));
    if (method === "GET" && (!action || action === "revisions")) {
      if (action === "revisions" && !n) return { revisions: await store.history(uid, id) };
      return store.load(uid, id, n ? Number(n) : undefined);
    }
    if (method === "POST" && action && !n) {
      return store.save(uid, id, await jsonBody(req, undefined, action === "revisions"), action === "restore");
    }
  }
  throw new ApiError(404, "Recurso indisponível.");
}

export function createApi(store: Scores, origins: string[], verify: VerifyToken, options: JobOptions = {}) {
  const jobs = new Jobs(store, options);
  const trash = new Trash(store, jobs, options.now);
  const accounts = new Accounts(store.db, jobs, options.now);
  const server = createServer({ requestTimeout: 30_000 }, async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Vary", "Origin");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    try {
      const origin = req.headers.origin;
      if (origin) {
        if (!origins.includes(origin)) throw new ApiError(403, "Origem não autorizada.");
        res.setHeader("Access-Control-Allow-Origin", origin);
      }
      if (req.method === "OPTIONS") {
        res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, Content-Encoding");
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
        res.writeHead(204).end();
        return;
      }
      const result = await route(req, store, verify, jobs, trash, accounts);
      if (result instanceof Download) {
        res.setHeader("Content-Type", result.type);
        res.setHeader("Content-Disposition", 'attachment; filename="' + result.filename + '"');
        res.setHeader("Access-Control-Expose-Headers", "Content-Disposition");
        res.setHeader("Content-Length", result.bytes.byteLength);
        res.end(result.bytes);
        return;
      }
      if (req.method === "POST" && req.url === "/exports") res.statusCode = 202;
      res.end(JSON.stringify(result));
    } catch (error) {
      req.resume();
      const problem =
        error instanceof ApiError ? error : new ApiError(503, "Biblioteca temporariamente indisponível.");
      res.statusCode = problem.status;
      // O diagnóstico pode ser baixado sem conteúdo, caminho ou identidade.
      const detail = problem instanceof DamagedRevision
        ? { code: "revision_damaged", revision: problem.revision } : {};
      res.end(JSON.stringify({ error: problem.message, ...detail }));
    }
  });
  server.once("listening", () => void jobs.start());
  server.once("close", () => jobs.close());
  return server;
}
