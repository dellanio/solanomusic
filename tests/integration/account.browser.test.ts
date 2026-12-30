import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { chromium } from "playwright-core";
import { build } from "vite";
import { expect, onTestFinished, test } from "vitest";
import { firebaseApi } from "../../src/api/firebase";
import { configuration } from "../../src/api/http";

async function listen(server: Server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  onTestFinished(async () => {
    server.close();
    server.closeAllConnections();
    await once(server, "close");
  });
  return "http://127.0.0.1:" + (server.address() as AddressInfo).port;
}

const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;

test.runIf(authHost && process.env.FIRESTORE_EMULATOR_HOST)(
  "Conta Google simulada salva, reabre a revisão após recarregar e encerra a sessão",
  async () => {
    let html = "";
    const origin = await listen(
      createServer((req, res) => {
        if (req.url !== "/") return res.writeHead(404).end();
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.end(html);
      }),
    );
    const config = configuration({ ...process.env, ALLOWED_ORIGINS: origin });
    expect(config.host).toBe("127.0.0.1");
    const app = initializeApp({ projectId: config.projectId }, randomUUID());
    onTestFinished(() => deleteApp(app));
    const api = await listen(firebaseApi(app, config.origins));

    // Um build por teste evita credenciais de .env e preserva o dist distribuído.
    const outDir = await mkdtemp(join(tmpdir(), "solano-conta-"));
    onTestFinished(() => rm(outDir, { recursive: true, force: true }));
    const env = {
      VITE_API_URL: api,
      VITE_FIREBASE_PROJECT_ID: config.projectId,
      VITE_FIREBASE_API_KEY: "demo-solano",
      VITE_FIREBASE_APP_ID: "1:1234567890:web:demo",
      VITE_FIREBASE_AUTH_DOMAIN: config.projectId + ".firebaseapp.com",
      VITE_FIREBASE_AUTH_EMULATOR_HOST: authHost,
      VITE_GOOGLE_DRIVE_CLIENT_ID: "",
    };
    await build({
      logLevel: "error",
      envFile: false,
      envPrefix: "SOLANO_INTEGRATION_",
      define: Object.fromEntries(
        Object.entries(env).map(([key, value]) => ["import.meta.env." + key, JSON.stringify(value)]),
      ),
      build: { outDir },
    });
    html = await readFile(join(outDir, "index.html"), "utf8");

    const browser = await chromium.launch(
      process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" },
    );
    onTestFinished(() => browser.close());
    const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    // O próprio emulador usa o carregador gapi.iframes. Só esses scripts públicos
    // são externos, sem repassar cabeçalhos, dados da sessão ou cookies.
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if ([origin, api, "http://" + authHost].includes(url.origin)) return route.continue();
      if (url.origin === "https://apis.google.com" && route.request().resourceType() === "script") {
        const response = await fetch(url, { redirect: "error" });
        return route.fulfill({
          status: response.status,
          body: await response.text(),
          contentType: "application/javascript",
        });
      }
      return route.abort();
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    context.setDefaultTimeout(20000);
    const button = (name: string | RegExp) => page.getByRole("button", { name, exact: true });
    const panel = page.locator("dialog");
    const tab = (name: string | RegExp) => panel.getByRole("button", { name, exact: true });
    const email = randomUUID() + "@example.com";

    async function recordView(view: "biblioteca" | "privacidade") {
      await mkdir("build/qa", { recursive: true });
      const previous = page.viewportSize()!;
      const body = panel.locator(".lib-body");
      const top = await body.evaluate(el => el.scrollTop);
      const name = view === "biblioteca" ? "Salvas na conta" : "Privacidade e armazenamento";
      const heading = panel.getByRole("heading", { name, exact: true });
      try {
        await heading.waitFor();
        await page.mouse.move(1, 1);
        for (const width of [360, 1440]) {
          await page.setViewportSize({ width, height: width === 360 ? 800 : 900 });
          await page.evaluate(async () => {
            await document.fonts.ready;
            await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
          });
          // Rolar a seção real evita exibir o identificador da conta sintética.
          await heading.evaluate(el => {
            const parent = el.closest(".lib-body")!;
            parent.scrollTop += el.getBoundingClientRect().top - parent.getBoundingClientRect().top - 10;
          });
          expect(await body.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
          await page.screenshot({
            path: join("build/qa", view + "-" + width + ".png"),
            animations: "disabled",
            caret: "hide",
            scale: "css",
          });
        }
      } finally {
        await page.setViewportSize(previous);
        await body.evaluate((el, y) => { el.scrollTop = y; }, top);
      }
    }

    await page.goto(origin);
    await button(/^Conta e sincronização/).click();
    await panel.getByRole("checkbox", { name: /Este aparelho é pessoal/ }).check();
    const [popup] = await Promise.all([page.waitForEvent("popup"), button("Entrar com Google").click()]);
    await popup.waitForURL("http://" + authHost + "/emulator/auth/handler**");
    expect(new URL(popup.url()).searchParams.get("providerId")).toBe("google.com");
    await popup.getByRole("button", { name: "Add new account" }).click();
    await popup.locator("#email-input").fill(email);
    await popup.locator("#sign-in").click();
    await panel.getByText("Salvas na conta").waitFor();
    await tab("Conta").click();
    await panel.getByText(email, { exact: true }).waitFor();
    const [saved] = await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().startsWith(api + "/scores/") &&
          r.url().endsWith("/revisions") &&
          r.request().method() === "POST",
      ),
      tab("Salvar na conta").click(),
    ]);
    expect(saved.status()).toBe(200);
    expect(await saved.json()).toMatchObject({ revision: 1 });
    await panel.getByText("Revisão confirmada na conta.").waitFor();

    await page.reload();
    const scoreUrl = saved.url().slice(0, -"/revisions".length);
    const [opened] = await Promise.all([
      page.waitForResponse((r) => r.url() === scoreUrl && r.request().method() === "GET"),
      panel.getByRole("button", { name: /Revisão 1 ·/ }).click(),
    ]);
    expect(opened.status()).toBe(200);
    expect(await opened.json()).toMatchObject({
      revision: 1,
      project: { score: { id: scoreUrl.split("/").at(-1) } },
    });
    await panel.waitFor({ state: "hidden" });
    await button(/^Conta e sincronização/).click();
    await panel.getByText("Revisão 1", { exact: true }).waitFor();
    await tab("Fechar").click();
    await button("Exportar").click();
    const remote = panel.getByRole("checkbox", { name: /Processar na conta/ });
    expect(await remote.count()).toBe(1);
    expect(await remote.isChecked()).toBe(true);
    const [queued, delivery] = await Promise.all([
      page.waitForResponse(r => r.url() === api + "/exports" && r.request().method() === "POST"),
      page.waitForEvent("download"), tab(/^Baixar MIDI,/).click(),
    ]);
    expect(queued.status()).toBe(202);
    expect(queued.request().postDataJSON()).toMatchObject({ revisionId: 1, format: "midi" });
    expect(queued.request().postDataJSON()).not.toHaveProperty("project");
    expect(delivery.suggestedFilename()).toMatch(/grade.*r1\.mid$/);
    expect((await readFile(await delivery.path())).toString("ascii", 0, 4)).toBe("MThd");
    // Uma falha da fila oferece a mesma revisão no aparelho, sem novo envio à API.
    await page.route(api + "/exports", route => route.fulfill({
      status: 503, headers: { "Access-Control-Allow-Origin": origin },
    }), { times: 1 });
    await button("Exportar").click();
    await tab(/^Baixar \.solano,/).click();
    await page.locator(".notice").filter({ hasText: /Sem resposta/ }).waitFor();
    await button("Exportar").click();
    const [local] = await Promise.all([
      page.waitForEvent("download"), tab("Gerar neste aparelho").click(),
    ]);
    expect(local.suggestedFilename()).toMatch(/r1\.solano$/);
    if (await panel.isVisible()) await tab("Fechar").click();
    // Na escola o editor permanece aberto, mas a API deixa de responder.
    await page.route(api + "/**", (route) => route.abort());
    await button(/^Renomear partitura/).click();
    await panel.locator("input[name=value]").fill("Arranjo a recuperar");
    await tab("Confirmar").click();
    await page.locator(".cloud-trigger.attention").waitFor();
    await page.reload();
    await panel.getByRole("button", { name: /Arranjo a recuperar.*Retomar/ }).waitFor();
    await page.unroute(api + "/**");
    const [resume] = await Promise.all([
      page.waitForResponse((r) => r.url() === saved.url() && r.request().method() === "POST"),
      panel.getByRole("button", { name: /Arranjo a recuperar.*Retomar/ }).click(),
    ]);
    expect(await resume.json()).toMatchObject({ revision: 2 });
    await page.locator(".cloud-trigger").getByText("Rev. 2").waitFor();
    const parallel = await context.newPage();
    await parallel.goto(origin);
    await parallel.getByRole("button", { name: /Arranjo a recuperar.*Revisão 2/ }).click();
    await parallel.getByRole("button", { name: /^Renomear partitura/ }).click();
    await parallel.locator("input[name=value]").fill("Segunda aba");
    await parallel.getByRole("button", { name: "Confirmar", exact: true }).click();
    await parallel.locator(".cloud-trigger").getByText("Rev. 3").waitFor();
    await button(/^Renomear partitura/).click();
    await panel.locator("input[name=value]").fill("Primeira aba");
    await tab("Confirmar").click();
    await page.locator(".cloud-trigger.attention").waitFor();
    await button(/^Conta e sincronização/).click();
    await panel.getByText(/Na conta · Segunda aba/).waitFor();
    await panel.getByText(/Neste aparelho · Primeira aba/).waitFor();
    await tab("Manter as duas versões").click();
    await page.locator(".cloud-trigger").getByText("Rev. 1").waitFor();
    await button("Minhas partituras, SolanoMusic").click();
    await panel.getByRole("button", { name: /Primeira aba .cópia.*Revisão 1/ }).waitFor();
    await panel.getByRole("button", { name: /Segunda aba.*Revisão 3/ }).click();
    await button("Minhas partituras, SolanoMusic").click();
    await tab("Histórico").click();
    const nameRevision = tab("Nomear revisão 2");
    await panel.locator(".revision").filter({ hasText: "Revisão 2" }).waitFor();
    expect(await nameRevision.count()).toBe(1);
    await nameRevision.click();
    await panel.getByLabel("Nome da revisão 2", { exact: true }).fill("Revisão para ensaio");
    await tab("Guardar nome").click();
    await panel.getByText("Revisão para ensaio", { exact: true }).waitFor();
    await panel
      .locator(".revision")
      .filter({ hasText: "Revisão 2" })
      .getByRole("button", { name: "Restaurar" })
      .click();
    // Simular a perda de resposta logo após confirmar a gravação no servidor.
    await page.route(
      scoreUrl + "/restore",
      async (route) => {
        const response = await route.fetch();
        expect(response.status()).toBe(200);
        await route.abort();
      },
      { times: 1 },
    );
    await tab("Confirmar restauração da revisão 2").click();
    await panel
      .getByRole("alert")
      .filter({ hasText: /Sem resposta/ })
      .waitFor();
    await tab("Confirmar restauração da revisão 2").click();
    await panel.waitFor({ state: "hidden" });
    await page.locator(".piece").filter({ hasText: "Arranjo a recuperar" }).waitFor();
    await page.locator(".cloud-trigger").getByText("Rev. 4").waitFor();
    await button("Minhas partituras, SolanoMusic").click();
    await panel.getByRole("button", { name: /Arranjo a recuperar.*Revisão 4/ }).waitFor();
    const search = panel.getByRole("searchbox", { name: "Buscar partituras" });
    expect(await search.count()).toBe(1);
    await search.fill("arranjo a recuperar");
    const article = panel.locator("article").filter({ hasText: "Arranjo a recuperar" });
    await article.getByRole("button", { name: "Ações da partitura" }).click();
    await tab("Mover e etiquetar").click();
    await panel.getByLabel("Pasta", { exact: true }).fill("Ensaios");
    await panel.getByLabel("Etiquetas separadas por vírgula").fill("São João, formação");
    await tab("Guardar organização").click();
    await article.getByRole("button", { name: "Adicionar aos favoritos" }).click();
    await article.getByRole("button", { name: "Remover dos favoritos" }).waitFor();
    await search.fill("sao joao");
    await tab("Favoritos").click();
    await panel.getByLabel("Filtrar por pasta").selectOption({ label: "Ensaios" });
    expect(await article.locator("svg.score-thumb").count()).toBe(1);
    await panel.getByRole("button", { name: /Arranjo a recuperar.*Revisão 4/ }).waitFor();
    await recordView("biblioteca");
    const trash = tab("Mover Arranjo a recuperar para a lixeira");
    expect(await trash.count()).toBe(1);
    await trash.click();
    await tab("Cancelar envio").click();
    await trash.click();
    await tab("Confirmar envio à lixeira").click();
    await panel.waitFor({ state: "hidden" });
    await button("Minhas partituras, SolanoMusic").click();
    await tab("Lixeira").click();
    await tab("Restaurar Arranjo a recuperar").click();
    await panel.getByRole("button", { name: /Arranjo a recuperar.*Revisão 4/ }).click();
    await panel.waitFor({ state: "hidden" });
    await page.locator(".cloud-trigger").getByText("Rev. 4").waitFor();
    await button(/^Conta e sincronização/).click();
    await recordView("privacidade");
    await tab("Limpar cópias confirmadas").click();
    await tab("Confirmar limpeza neste aparelho").click();
    await panel.getByText(/Limpeza concluída/).waitFor();
    const exportData = tab("Baixar meus dados");
    expect(await exportData.count()).toBe(1);
    const [archive] = await Promise.all([page.waitForEvent("download"), exportData.click()]);
    expect(archive.suggestedFilename()).toMatch(/\.zip$/);
    expect(await archive.failure()).toBeNull();
    await tab("Encerrar minha conta").click();
    const close = tab("Confirmar e entrar novamente");
    expect(await close.isDisabled()).toBe(true);
    await panel.getByLabel(/Digite ENCERRAR/).fill("ENCERRAR");
    expect(await close.isEnabled()).toBe(true);
    await tab("Cancelar encerramento").click();
    await tab("Sair da conta").click();
    await tab("Confirmar saída").click();
    await panel.waitFor({ state: "hidden" });
    await page.reload();
    await button(/^Conta e sincronização/).click();
    await tab("Entrar com Google").waitFor();
    expect(await page.getByText(email).count()).toBe(0);
    expect(await page.getByText("Arranjo a recuperar").count()).toBe(0);
    await parallel.getByRole("button", { name: /^Conta e sincronização/ }).click();
    await parallel.getByRole("button", { name: "Entrar com Google" }).waitFor();
    expect(await parallel.getByText("Segunda aba").count()).toBe(0);

    // Reentrada e encerramento só na conta sintética criada neste teste.
    // A configuração validada acima restringe a API e o provedor aos emuladores.
    const [again] = await Promise.all([page.waitForEvent("popup"), tab("Entrar com Google").click()]);
    await again.waitForURL("http://" + authHost + "/emulator/auth/handler**");
    await again.getByText(email, { exact: true }).click();
    await panel.getByText("Salvas na conta").waitFor();
    await tab("Conta").click();
    await panel.getByText(email, { exact: true }).waitFor();
    await tab("Encerrar minha conta").click();
    await panel.getByLabel(/Digite ENCERRAR/).fill("ENCERRAR");
    const [reauth] = await Promise.all([page.waitForEvent("popup"), close.click()]);
    await reauth.waitForURL("http://" + authHost + "/emulator/auth/handler**");
    expect(new URL(reauth.url()).searchParams.get("providerId")).toBe("google.com");
    const [closed] = await Promise.all([
      page.waitForResponse(r => r.url() === api + "/account/close" && r.request().method() === "POST"),
      reauth.getByText(email, { exact: true }).click(),
    ]);
    expect(closed.status()).toBe(200);
    await panel.waitFor({ state: "hidden" });
    await page.reload();
    await button(/^Conta e sincronização/).click();
    await tab("Entrar com Google").waitFor();
    expect(await page.getByText(email).count()).toBe(0);
    expect(errors).toEqual([]);
  },
  120000,
);
