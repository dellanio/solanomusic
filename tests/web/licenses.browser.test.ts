import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, type Browser } from "playwright-core";
import { afterAll, beforeAll, expect, test } from "vitest";

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
}, 35_000);
afterAll(async () => { await browser?.close(); }, 20_000);

test("SM-61 avisos offline abrem com Enter e devolvem foco à Ajuda com Escape e Fechar", async () => {
  const page = await browser.newPage({ offline: true, viewport: { width: 360, height: 740 } });
  const file = pathToFileURL(resolve("dist/index.html")).href;
  const requests: string[] = [];
  const errors: string[] = [];
  page.setDefaultTimeout(6000);
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", request => {
    if (request.url() !== file || !request.isNavigationRequest()) requests.push(request.url());
  });
  try {
    await page.goto(file);
    await page.locator(".staff svg").first().waitFor();
    expect(await page.evaluate(() => navigator.onLine)).toBe(false);
    // A barra de atalhos está recolhida em 360 px. A ajuda também fica na biblioteca.
    await page.getByRole("button", { name: "Minhas partituras, SolanoMusic", exact: true }).click();
    await page.getByRole("button", { name: "Atalhos e ajuda", exact: true }).click();
    await page.getByRole("dialog", { name: "Atalhos de escrita" }).waitFor();
    const link = page.getByRole("link", { name: /licenças/i });
    const dialog = page.getByRole("dialog", { name: /licenças/i });
    await link.focus();
    for (const key of ["Escape", "Enter"]) {
      await page.keyboard.press("Enter");
      await dialog.waitFor({ timeout: 2000 });
      expect(await dialog.getByRole("button", { name: /fechar/i }).evaluate(el => el === document.activeElement))
        .toBe(true);
      expect(await dialog.locator("pre").textContent()).toContain("GNU LESSER GENERAL PUBLIC LICENSE");
      expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      await page.keyboard.press(key);
      await dialog.waitFor({ state: "hidden" });
      expect(await link.evaluate(el => el === document.activeElement)).toBe(true);
    }
    expect(requests).toEqual([]);
    expect(errors).toEqual([]);
  } finally {
    await page.close();
  }
}, 20_000);
