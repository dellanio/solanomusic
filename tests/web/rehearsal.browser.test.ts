import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import { expect, test } from "vitest";

test("SM-41 ensaio offline com A–B, pausa, cursor e retorno do foco em 360 px", async () => {
  const browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" },
  );
  try {
    const page = await browser.newPage({ viewport: { width: 360, height: 800 }, offline: true, locale: "pt-BR" });
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    page.setDefaultTimeout(6000);
    await page.goto(pathToFileURL(resolve("dist/index.html")).href);
    await page.locator(".staff svg").first().waitFor();
    const initial = await page.evaluate("localStorage.getItem('solano:atual')");
    await button("Mixagem").click();
    await page.getByText("Ordem de execução e velocidade", { exact: true }).click();
    const range = page.locator('[name="range"]');
    expect(await range.count()).toBe(1);
    await range.check();
    await page.locator('[name="from"]').fill("1");
    await page.locator('[name="to"]').fill("2");
    await page.locator('[name="loop"]').check();
    await page.locator('[name="speed"]').fill("137");
    await page.locator('[name="metronome"]').check();
    await button("Confirmar").click();
    await button("Reproduzir").click();
    await page.locator(".staff-selection rect").first().waitFor();
    const pause = button("Pausar");
    expect(await pause.evaluate(el => document.activeElement === el)).toBe(true);
    await page.keyboard.press("Enter");
    await button("Continuar").waitFor();
    const rewind = button("Voltar ao início");
    expect(await rewind.count()).toBe(1);
    await rewind.click();
    expect(await button("Continuar").count()).toBe(1);
    const initialCursor = () => page.locator(".staff-selection rect").first().getAttribute("x");
    const atA = await initialCursor();
    expect(atA).not.toBeNull();
    await button("Avançar evento").click();
    expect(await initialCursor()).not.toBe(atA);
    await rewind.click();
    expect(await initialCursor()).toBe(atA);
    expect(await rewind.evaluate(el => document.activeElement === el)).toBe(true);
    expect(await page.evaluate("document.documentElement.scrollWidth")).toBeLessThanOrEqual(360);
    await button("Continuar").focus();
    await page.keyboard.press("Enter");
    await pause.waitFor();
    await button("Avançar evento").click();
    await button("Parar").click();
    expect(await button("Reproduzir").evaluate(el => document.activeElement === el)).toBe(true);
    expect(await page.evaluate("localStorage.getItem('solano:atual')")).toBe(initial);
    expect(await page.evaluate("document.documentElement.scrollWidth")).toBeLessThanOrEqual(360);
  } finally {
    await browser.close();
  }
}, 35000);
