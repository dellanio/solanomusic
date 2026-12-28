import { createServer, type IncomingMessage } from "node:http";
import { ApiError, type Scores } from "./scores";

type VerifyToken = (token: string) => Promise<{ uid: string; firebase: { sign_in_provider: string } }>;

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
  return user.uid;
}

async function jsonBody(req: IncomingMessage) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] ?? ""))
    throw new ApiError(415, "Envie dados em JSON.");
  const limit = 8 * 1024 * 1024 + 4096;
  const tooBig = new ApiError(413, "Limite de 8 MiB por projeto.");
  if (Number(req.headers["content-length"]) > limit) throw tooBig;
  const parts: Buffer[] = [];
  let total = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    total += chunk.length;
    if (total > limit) throw tooBig;
    parts.push(chunk);
  }
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(parts))) as unknown;
  } catch {
    throw new ApiError(400, "JSON inválido.");
  }
}

async function route(req: IncomingMessage, store: Scores, verify: VerifyToken) {
  const { method, url } = req;
  if (method === "GET" && url === "/healthz") return { ok: true };
  const uid = await authenticate(req, verify);
  if (method === "GET" && url === "/scores") return { scores: await store.list(uid) };
  const match = /^\/scores\/([^/?#]+)(?:\/(restore|revisions)(?:\/([1-9][0-9]*))?)?$/.exec(url ?? "");
  if (match) {
    const [, raw, action, n] = match;
    let id: string;
    try {
      id = decodeURIComponent(raw!);
    } catch {
      throw new ApiError(400, "Identificador inválido.");
    }
    if (method === "GET" && action !== "restore") {
      if (action === "revisions" && !n) return { revisions: await store.history(uid, id) };
      return store.load(uid, id, n ? Number(n) : undefined);
    }
    if (method === "POST" && action && !n) {
      return store.save(uid, id, await jsonBody(req), action === "restore");
    }
  }
  throw new ApiError(404, "Recurso indisponível.");
}

export function createApi(store: Scores, origins: string[], verify: VerifyToken) {
  return createServer({ requestTimeout: 30_000 }, async (req, res) => {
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
        res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        res.writeHead(204).end();
        return;
      }
      const result = await route(req, store, verify);
      res.end(JSON.stringify(result));
    } catch (error) {
      req.resume();
      const problem =
        error instanceof ApiError ? error : new ApiError(503, "Biblioteca temporariamente indisponível.");
      res.statusCode = problem.status;
      res.end(JSON.stringify({ error: problem.message }));
    }
  });
}
