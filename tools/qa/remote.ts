import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { resolve } from "node:path";
import { deleteApp, initializeApp, type App } from "firebase-admin/app";
import { chromium, type Browser, type Page } from "playwright-core";
import { build } from "vite";
import { firebaseApi } from "../../src/api/firebase";
import { configuration } from "../../src/api/http";
import { CloudApi } from "../../src/web/cloud/client";
import { medium } from "./medium";
import { summarizeRemote, type RemoteTrial } from "./remote-stats";

declare global {
  interface Window { SolanoRemote: typeof import("./remote-page") }
}

const network = { latency: 80, uploadThroughput: 1250000, downloadThroughput: 1250000 };
const scenarios = ["auto-cold", "auto-warm", "manual-cold", "manual-warm"];
const source = medium(true);
const fixture = JSON.stringify(source);
const rows: (RemoteTrial & { gzip: boolean; sha256: string; jsonBytes: number })[] = [];
const errors: string[] = [];
const servers: Server[] = [];
let app: App | undefined;
let browser: Browser | undefined;
let bundle = "";
let api = "";

async function listen(server: Server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  servers.push(server);
  return "http://127.0.0.1:" + (server.address() as AddressInfo).port;
}

// Somente os emuladores locais validados por configuration(). As credenciais
// sintéticas ficam em memória e não entram no HTML, no relatório ou nos logs.
async function account(host: string) {
  const id = randomUUID();
  const response = await fetch("http://" + host +
    "/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=demo-solano", {
    method: "POST", redirect: "error", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      requestUri: "http://localhost", returnSecureToken: true,
      postBody: new URLSearchParams({
        providerId: "google.com",
        id_token: JSON.stringify({ sub: id, email: id + "@example.com", email_verified: true }),
      }).toString(),
    }),
  });
  assert.equal(response.status, 200, "O Auth local recusou a sessão de controle.");
  const user = await response.json() as { idToken: string; localId: string };
  assert.ok(user.idToken && user.localId);
  return { uid: user.localId, token: user.idToken };
}

async function instrument(page: Page, endpoint: string) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  const { ruleIds } = await cdp.send("Network.emulateNetworkConditionsByRule", {
    offline: false, matchedNetworkConditions: [{ urlPattern: "", ...network }],
  });
  assert.ok(ruleIds[0], "O CDP não confirmou a regra de rede.");
  await cdp.send("Network.overrideNetworkState", { offline: false, ...network });
  const requests: string[] = [];
  const applied = new Set<string>();
  cdp.on("Network.requestWillBeSent", ({ requestId, request }) => {
    if (request.method === "POST" && request.url === endpoint) requests.push(requestId);
  });
  // Os dois eventos do CDP podem chegar em qualquer ordem.
  cdp.on("Network.requestWillBeSentExtraInfo", ({ requestId, appliedNetworkConditionsId }) => {
    if (appliedNetworkConditionsId === ruleIds[0]) applied.add(requestId);
  });
  return {
    reset() { requests.length = 0; },
    checked() { return requests.length === 1 && applied.has(requests[0]!); },
  };
}

function publish() {
  const summary = Object.fromEntries(scenarios.map(s => [
    s, summarizeRemote(rows.filter(r => r.scenario === s), s),
  ]));
  mkdirSync("build/qa", { recursive: true });
  writeFileSync("build/qa/remote.json", JSON.stringify({
    browser: browser?.version(), node: process.version, bundle, network,
    fixture: { staves: 12, measures: 120, events: 10000, bytes: Buffer.byteLength(fixture) },
    method: {
      app: "CloudApi, Sync, IndexedDB e API Firebase do projeto. Auth e Firestore em emuladores locais.",
      profile: "CDP a 10 Mbit/s nos dois sentidos, em bytes/s na tabela. Latência de 80 ms. Regra conferida em cada POST.",
      cold: "Primeiro envio do navegador para a API em contexto novo. Base criada em Node.",
      warm: "Envio anterior à mesma URL no contexto do par, com conta de controle separada e base idêntica.",
      confirmation: "Da edição de uma semínima à revisão 2 confirmada pelo Sync. Inclui rascunho, espera, envio e baixa local.",
      stages: "editMs, localMs, sendMs, receiveMs e confirmMs são tempos desde o início. readMs mede o GET posterior.",
      integrity: "A mesma edição por rodada nos quatro perfis. Conferência SHA-256 entre edição, envio, rascunho e GET.",
      limits: "Ensaio local em Chrome headless. Não comprova desempenho de rede externa ou de aparelho físico.",
    },
    errors, summary, rows,
  }, null, 2) + "\n");
  return summary;
}

async function run() {
  // O build do Vite pode definir NODE_ENV. Validar o ambiente de partida.
  const env = { ...process.env };
  const auth = env.FIREBASE_AUTH_EMULATOR_HOST;
  assert.ok(auth && env.FIRESTORE_EMULATOR_HOST, "Inicie os emuladores de Auth e Firestore.");
  const built = await build({
    configFile: false, publicDir: false, envFile: false, envPrefix: "SM_REMOTE_QA_", logLevel: "error",
    build: { write: false, target: "es2022", lib: {
      entry: resolve("tools/qa/remote-page.ts"), formats: ["iife"], name: "SolanoRemote",
    } },
  });
  const result = Array.isArray(built) ? built[0] : built;
  assert.ok(result && "output" in result);
  const script = result.output.find(item => item.type === "chunk" && item.isEntry);
  assert.ok(script?.type === "chunk");
  bundle = createHash("sha256").update(script.code).digest("hex");
  const origin = await listen(createServer((req, res) => {
    if (req.url === "/remote.js") return res.writeHead(200, { "Content-Type": "text/javascript" }).end(script.code);
    if (req.url === "/medium.json") return res.writeHead(200, { "Content-Type": "application/json" }).end(fixture);
    if (req.url !== "/") return res.writeHead(404).end();
    res.setHeader("Content-Security-Policy", "default-src 'none'; script-src 'self'; connect-src 'self' " + api);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end('<!doctype html><html lang="pt-BR"><title>Prova de sincronização</title><script src="/remote.js"></script></html>');
  }));
  const config = configuration({ ...env, ALLOWED_ORIGINS: origin });
  assert.equal(config.host, "127.0.0.1");
  assert.equal(config.projectId, "demo-solano");
  app = initializeApp({ projectId: config.projectId }, randomUUID());
  const server = firebaseApi(app, config.origins);
  const posts: { requestBytes: number; gzip: boolean; status: number }[] = [];
  server.prependListener("request", (req, res) => {
    if (req.method !== "POST" || !req.url?.endsWith("/revisions")) return;
    const request = { requestBytes: Number(req.headers["content-length"]),
      gzip: req.headers["content-encoding"] === "gzip", status: 0 };
    posts.push(request);
    res.once("finish", () => { request.status = res.statusCode; });
  });
  api = await listen(server);
  const users = await Promise.all(scenarios.map(() => account(auth)));
  assert.equal(new Set(users.map(u => u.uid)).size, scenarios.length);
  browser = await chromium.launch(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });

  for (let run = 1; run <= 30; run++) {
    const id = "qa-remota-" + String(run).padStart(2, "0");
    let digest = "";
    for (const manual of [false, true]) {
      const offset = manual ? 2 : 0;
      const client = new CloudApi(api, async () => users[offset]!.token);
      const context = await browser.newContext({ serviceWorkers: "block" });
      try {
        const project = structuredClone(source);
        project.score.id = id;
        const seed = await client.append({ project, base: 0, operationId: randomUUID() });
        const page = await context.newPage();
        await page.goto(origin);
        await page.evaluate(() => window.SolanoRemote.load());
        const profile = await instrument(page, api + "/scores/" + id + "/revisions");
        for (const warm of [false, true]) {
          const i = offset + Number(warm);
          const scenario = scenarios[i]!;
          await page.evaluate(input => window.SolanoRemote.prepare(input),
            { api, id, ...users[i]!, ...(warm ? {} : { seed }) });
          posts.length = 0;
          profile.reset();
          const reading = await page.evaluate(value => window.SolanoRemote.measure(value), manual);
          if (!digest) digest = reading.sha256;
          const row = {
            scenario, run, ...reading, sameContent: reading.sameContent && reading.sha256 === digest,
            posts: posts.length, requestBytes: posts[0]?.requestBytes ?? 0, gzip: !!posts[0]?.gzip,
            status: posts[0]?.status ?? 0, networkApplied: profile.checked(),
          };
          rows.push(row);
          if (summarizeRemote([row], scenario).valid !== 1) {
            throw new Error("Confirmação inválida em " + scenario + " na rodada " + run +
              ". Rede aplicada " + row.networkApplied + ", POST " + row.posts + ", status " + row.status +
              ", conteúdo " + row.sameContent + ", rascunho " + row.draftAck + ".");
          }
        }
      } finally {
        client.dispose();
        await context.close();
        publish();
      }
    }
    console.log("SM-58 remoto " + run + "/30 · " + rows.slice(-4)
      .map(row => row.scenario + " " + Math.round(row.confirmMs) + " ms").join(" · "));
  }
}

try {
  await run();
} catch (error) {
  const name = error instanceof Error ? error.message.split("\n")[0]!.slice(0, 230) : "Erro de medição";
  errors.push(name);
  console.error(name);
  process.exitCode = 1;
} finally {
  const summary = publish();
  for (const [scenario, stats] of Object.entries(summary)) {
    console.log("SM-58 remoto " + scenario + " " + JSON.stringify(stats));
    if (stats.decision === "incompleta") process.exitCode = 1;
  }
  await browser?.close();
  for (const server of servers.reverse()) {
    const closed = once(server, "close");
    server.close();
    server.closeAllConnections();
    await closed;
  }
  if (app) await deleteApp(app);
}
