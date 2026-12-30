import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { build } from "vite";
import { expect, test } from "vitest";
import { createScore } from "../../src/web/music";

const host = "editor.example.test";
const root = "https://" + host + "/";
const selector = root + "seletor";
const guest = createScore("Caderno de flauta", "flute", 2);

// Interface de produção com um seletor de conta local. Nenhum pedido sai do Chromium.
async function editor() {
  const outDir = await mkdtemp(join(tmpdir(), "solano-retorno-"));
  const env = {
    VITE_API_URL: "https://api.example.test",
    VITE_FIREBASE_PROJECT_ID: "demo-solano", VITE_FIREBASE_API_KEY: "demo",
    VITE_FIREBASE_APP_ID: "1:1234567890:web:demo", VITE_FIREBASE_AUTH_DOMAIN: host,
    VITE_GOOGLE_DRIVE_CLIENT_ID: "", VITE_FIREBASE_AUTH_EMULATOR_HOST: "",
  };
  try {
    await build({
      logLevel: "error", envFile: false, envPrefix: "SOLANO_RETURN_",
      plugins: [{
        name: "seletor-sintetico", enforce: "pre",
        resolveId(source, importer) {
          if (source === "firebase/auth" && importer?.endsWith("/src/web/cloud/session.ts"))
            return "\0autenticacao-sintetica";
        },
        load(id) {
          if (id === "\0autenticacao-sintetica") return `
            export const initializeAuth = () => ({ currentUser: null });
            export const browserLocalPersistence = {}, inMemoryPersistence = {}, browserPopupRedirectResolver = {};
            export const connectAuthEmulator = () => {}, signOut = () => {}, setPersistence = () => {};
            export const onAuthStateChanged = (_, next) => { next(null); return () => {}; };
            export class GoogleAuthProvider { setCustomParameters() {} }
            export async function signInWithPopup() { throw {code:"auth/popup-closed-by-user"}; }
            export const reauthenticateWithPopup = signInWithPopup;
            export function signInWithRedirect() { location.assign("/seletor"); return new Promise(() => {}); }
            export async function getRedirectResult() { return null; }
          `;
        },
      }],
      define: Object.fromEntries(Object.entries(env).map(([key, value]) =>
        ["import.meta.env." + key, JSON.stringify(value)])),
      build: { outDir },
    });
    return await readFile(join(outDir, "index.html"), "utf8");
  } finally { await rm(outDir, { recursive: true, force: true }); }
}

test("SM-22 · o cancelamento na própria aba reabre a obra e oferece outra janela", async () => {
  const html = await editor();
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
  try {
    // 720 × 540 equivale à área útil de 1440 × 1080 com ampliação de 200%.
    for (const [width, height] of [[1440, 900], [1024, 900], [768, 900], [360, 800], [720, 540]] as const) {
      const page = await browser.newPage({ viewport: { width, height } });
      page.setDefaultTimeout(6000);
      const errors: string[] = [];
      page.on("pageerror", e => errors.push(e.name));
      await page.route("**/*", route => {
        const url = route.request().url();
        if (url === root) return route.fulfill({ contentType: "text/html", body: html });
        if (url === selector)
          return route.fulfill({ contentType: "text/html", body: '<a href="/">Cancelar</a>' });
        errors.push(route.request().resourceType());
        return route.abort();
      });
      const button = (name: string | RegExp) => page.getByRole("button", { name, exact: true });
      await page.goto(selector);
      const draft = JSON.stringify({ project: guest, updated: Date.now() });
      await page.evaluate(([id, content]) => {
        localStorage.setItem("solano:obra:" + id, content!);
        localStorage.setItem("solano:atual", id!);
      }, [guest.score.id, draft]);
      await page.goto(root);
      await button(/^Conta e sincronização/).click();
      await button("Entrar com Google").waitFor();
      expect(await button("Entrar nesta aba").isVisible()).toBe(true);
      if (width === 1440) {
        await page.evaluate(() => localStorage.setItem("solano:atual", "outra-obra"));
        await button("Entrar nesta aba").click();
        await page.getByText(/A obra mudou em outra aba/).waitFor();
        expect(page.url()).toBe(root);
        await page.evaluate(id => localStorage.setItem("solano:atual", id), guest.score.id);
      }
      await button("Entrar nesta aba").click();
      await page.waitForURL(selector);
      await page.getByText("Cancelar").click();
      await page.getByText(/Entrada não concluída/).waitFor();
      expect(await page.locator(".filename").textContent()).toContain(guest.score.title);
      expect(await page.evaluate(id => localStorage.getItem("solano:obra:" + id), guest.score.id)).toBe(draft);
      expect(await page.evaluate(() => sessionStorage.getItem("solano:retorno-google"))).toBeNull();
      expect(await page.locator(".lib-body").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      await mkdir("build/qa", {recursive: true});
      await page.screenshot({ path: "build/qa/retorno-google-" + width + ".png", animations: "disabled" });
      await button("Entrar com Google").click();
      await page.getByText(/Entrada cancelada/).waitFor();
      expect(errors).toEqual([]);
      await page.close();
    }
  } finally { await browser.close(); }
}, 60000);
