import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { chromium, type CDPSession } from "playwright-core";
import { build } from "vite";
import { expect } from "vitest";
import { firebaseApi } from "../../../src/api/firebase";
import { configuration } from "../../../src/api/http";
import type { Format, Renderer } from "../../../src/api/jobs/contracts";
import { printRevision } from "../../../src/api/jobs/press";
import { serverRenderers } from "../../../src/api/jobs/render";
import { CloudApi } from "../../../src/web/cloud/client";
import { localDrive } from "./drive-local";

type Dispose = () => Promise<unknown>;
export async function startLocal() {
  const cleanup: Dispose[] = [];
  async function close() {
    for (const dispose of cleanup.reverse()) await dispose();
  }
  async function listen(server: Server) {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    cleanup.push(async () => {
      const closed = once(server, "close");
      server.close();
      server.closeAllConnections();
      await closed;
    });
    return "http://127.0.0.1:" + (server.address() as AddressInfo).port;
  }

  try {
    const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
    if (!authHost || !/^127\.0\.0\.1:\d+$/.test(authHost)) throw new Error("Use o Auth local.");
    let html = "";
    const origin = await listen(createServer((_req, res) => {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end(html);
    }));
    const config = configuration({ ...process.env, ALLOWED_ORIGINS: origin });
    if (config.host !== "127.0.0.1" || config.projectId !== "demo-solano")
      throw new Error("Use somente os dois emuladores do projeto demo-solano.");
    const app = initializeApp({ projectId: config.projectId }, randomUUID());
    cleanup.push(() => deleteApp(app));
    // Conte as execuções reais, inclusive se a fila repetir uma tarefa sem novo POST.
    const renders: Format[] = [];
    function track(render: Renderer): Renderer {
      const counted: Renderer = (project, request, signal) => {
        renders.push(request.format);
        return render(project, request, signal);
      };
      if (render.validate) counted.validate = render.validate;
      return counted;
    }
    await build({ configFile: resolve("vite.press.ts"), logLevel: "error" });
    const api = await listen(firebaseApi(app, config.origins, {
      renderers: {
        ...serverRenderers,
        midi: track(serverRenderers.midi),
        mp3: track(serverRenderers.mp3),
        pdf: track(printRevision),
      },
    }));
    const outDir = await mkdtemp(join(tmpdir(), "solano-continuidade-"));
    cleanup.push(() => rm(outDir, { recursive: true, force: true }));
    const env = {
      VITE_API_URL: api,
      VITE_FIREBASE_PROJECT_ID: config.projectId,
      VITE_FIREBASE_API_KEY: "demo-solano",
      VITE_FIREBASE_APP_ID: "1:1234567890:web:demo",
      VITE_FIREBASE_AUTH_DOMAIN: "demo-solano.firebaseapp.com",
      VITE_FIREBASE_AUTH_EMULATOR_HOST: authHost,
      VITE_GOOGLE_DRIVE_CLIENT_ID: "cliente-de-controle",
      VITE_GOOGLE_PICKER_API_KEY: "chave-do-ensaio",
      VITE_GOOGLE_PICKER_APP_ID: "1234567890",
    };
    let isolated = false;
    await build({
      logLevel: "error", envFile: false, envPrefix: "SOLANO_CONTINUITY_",
      plugins: [{
        name: "seletor-local", enforce: "pre",
        resolveId(source, importer) {
          if (source === "firebase/auth" && importer?.endsWith("/src/web/cloud/session.ts")) {
            isolated = true;
            return resolve("tests/integration/continuity/auth-local.ts");
          }
        },
      }],
      define: Object.fromEntries(
        Object.entries(env).map(([key, value]) => ["import.meta.env." + key, JSON.stringify(value)]),
      ),
      build: { outDir },
    });
    expect(isolated).toBe(true);
    html = await readFile(join(outDir, "index.html"), "utf8");
    const browser = await chromium.launch(
      process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" },
    );
    cleanup.push(() => browser.close());
    const auth = "http://" + authHost;

    async function device() {
      const context = await browser.newContext({
        serviceWorkers: "block", viewport: { width: 1400, height: 900 },
      });
      const errors: string[] = [];
      let offline = false;
      const sessions = new Set<CDPSession>();
      const network = (session: CDPSession) => session.send("Network.overrideNetworkState", {
        offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1,
      });
      context.setDefaultTimeout(12000);
      context.on("page", page => page.on("pageerror", error => errors.push(error.name)));
      await context.addInitScript(localDrive);
      await context.route("**/*", route => {
        const url = new URL(route.request().url());
        // O editor continua instalado no loopback. Uma página criada por
        // route.fulfill perde a origem de rede local em algumas versões do Chrome.
        if (url.origin === origin) return route.continue();
        if (url.origin === auth || url.origin === api)
          return offline ? route.abort("internetdisconnected") : route.continue();
        errors.push("Recurso não local " + route.request().resourceType());
        return route.abort();
      });
      return {
        context, errors,
        async setOffline(value: boolean) {
          offline = value;
          // A rota bloqueia de fato os dois serviços. O Chrome sinaliza a
          // mudança também em navigator.onLine e nos eventos online e offline.
          await Promise.all([...sessions].map(network));
        },
        async open() {
          const page = await context.newPage();
          const session = await context.newCDPSession(page);
          sessions.add(session);
          page.once("close", () => sessions.delete(session));
          await session.send("Network.enable");
          if (offline) await network(session);
          await page.goto(origin);
          return page;
        },
      };
    }

    // A leitura independente usa a mesma identidade de controle no emulador.
    // Nenhum cabeçalho ou token fica gravado fora da memória deste processo.
    async function check(sub: string) {
      const response = await fetch(auth + "/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=demo-solano", {
        method: "POST", redirect: "error", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestUri: "http://localhost", returnSecureToken: true,
          postBody: new URLSearchParams({
            providerId: "google.com",
            id_token: JSON.stringify({ sub, email: sub + "@example.test", email_verified: true }),
          }).toString(),
        }),
      });
      expect(response.status).toBe(200);
      const { idToken } = await response.json() as { idToken: string };
      return {
        account: new CloudApi(api, async () => idToken),
        async denied(path: string) {
          const result = await fetch(api + path, {
            redirect: "error", headers: { Authorization: "Bearer " + idToken },
          });
          expect(result.status).toBe(404);
          expect(result.headers.has("Content-Disposition")).toBe(false);
          expect(result.headers.get("Content-Type")).toContain("application/json");
          return result.json();
        },
      };
    }
    return { api, device, check, close, renders };
  } catch (error) {
    await close();
    throw error;
  }
}
