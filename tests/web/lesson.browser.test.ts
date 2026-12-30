import { mkdir, readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import { expect, test } from "vitest";

test("SM-35 · interrompe a transferência do editor, recusa sessão injetada e permite repetir sem login", async () => {
  const browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" },
  );
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 850 } });
    page.setDefaultTimeout(8000);
    const url = "https://aula.example.test/";
    const html = await readFile("dist/index.html", "utf8");
    const errors: string[] = [];
    const downloads: string[] = [];
    const privateHeaders: string[] = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("download", file => downloads.push(file.suggestedFilename()));
    await page.context().addCookies([{ url, name: "controle", value: "cookie-sintetico" }]);
    let release = () => {};
    const hold = new Promise<void>(resolve => { release = resolve; });
    let attempt = 0;
    await page.route("**/*", async route => {
      const request = route.request();
      if (new URL(request.url()).origin !== new URL(url).origin) return route.abort();
      if (request.isNavigationRequest()) return route.fulfill({ body: html, contentType: "text/html" });
      if (request.url() !== url) return route.abort();
      const headers = await request.allHeaders();
      for (const name of ["cookie", "authorization", "referer"]) if (headers[name]) privateHeaders.push(name);
      const index = ++attempt;
      if (index === 1) {
        await hold;
        await route.abort().catch(() => {});
        return;
      }
      if (index === 2) return route.abort();
      // Um HTTP 200 pode acabar depois da licença, com o módulo principal
      // completo. O analisador HTML fecha os elementos faltantes sozinho.
      const body = index === 3 ? html.replace('id="root">', 'id="root"><p>Conteúdo de uma sessão</p>') :
        index === 4 ? html.slice(0, html.lastIndexOf('<template id="leitor-licencas"')) : html;
      return route.fulfill({ body, contentType: "text/html" });
    });
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    async function capture(state: "preparo" | "pronta") {
      await mkdir("build/qa", { recursive: true });
      const anchor = state === "preparo" ? button("Cancelar preparo") : page.locator(".lib-body .success-message");
      await anchor.waitFor();
      for (const [width, height] of [[360, 800], [1440, 900]] as const) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        if (state === "preparo") {
          expect(await anchor.evaluate(el => el === document.activeElement)).toBe(true);
          const bottom = await anchor.evaluate(el => el.getBoundingClientRect().bottom);
          const top = await page.locator(".lib-body fieldset").first().evaluate(el => el.getBoundingClientRect().top);
          expect(top - bottom).toBeGreaterThanOrEqual(8);
        }
        await anchor.scrollIntoViewIfNeeded();
        const dimensions = await page.locator("dialog, .library-panel, .lib-body")
          .evaluateAll(elements => elements.map(el => el.scrollWidth <= el.clientWidth + 1));
        expect(dimensions, "Largura de " + width + " px").toEqual([true, true, true]);
        await page.screenshot({ path: "build/qa/aula-" + state + "-" + width + ".png", animations: "disabled" });
      }
      await page.setViewportSize({ width: 390, height: 850 });
    }
    await page.goto(url + "?via=controle-ficticio");
    await button("Minhas partituras, SolanoMusic").click();
    const prepare = button("Preparar aula offline");
    const start = page.waitForRequest(r => !r.isNavigationRequest() && r.url() === url);
    await prepare.click();
    await start;
    expect(downloads).toEqual([]);
    expect(await page.locator(".lib-body .success-message").count()).toBe(0);
    await capture("preparo");
    await page.keyboard.press("Enter");
    release();
    await page.getByText(/preparo cancelado/i).waitFor();
    await expect.poll(() => prepare.evaluate(el => el === document.activeElement)).toBe(true);
    await prepare.click();
    await page.locator(".lib-body [role=alert]").filter({ hasText: /editor|rede/i }).first().waitFor();
    expect(downloads).toEqual([]);
    await prepare.click();
    await page.locator(".lib-body [role=alert]").filter({ hasText: /versão publicada/i }).first().waitFor();
    expect(downloads).toEqual([]);
    await prepare.click();
    await page.locator(".lib-body [role=alert]").filter({ hasText: /incomplet/i }).first().waitFor();
    expect(downloads).toEqual([]);
    expect(await page.locator(".lib-body .success-message").count()).toBe(0);
    const result = page.waitForEvent("download", { timeout: 30000 });
    await prepare.click();
    const file = await result;
    expect(await file.failure()).toBeNull();
    await page.locator(".lib-body .success-message").filter({ hasText: /Partitura\.pdf/i }).waitFor();
    await capture("pronta");
    expect(downloads).toHaveLength(1);
    expect(privateHeaders).toEqual([]);
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
}, 60000);
