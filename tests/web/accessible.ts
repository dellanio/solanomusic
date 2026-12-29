import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, firefox, webkit, type Browser, type Locator, type Page } from "playwright-core";
import { afterAll, beforeAll, expect } from "vitest";
import { parseProject } from "../../src/core/archive";
import { audit } from "../../tools/qa/acesso";

let browser: Browser;
beforeAll(async () => {
  const name = process.env.SOLANO_ACESSO ?? "chromium";
  if (name === "firefox") browser = await firefox.launch();
  else if (name === "webkit") browser = await webkit.launch();
  else if (name === "chromium")
    browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
  else throw new Error("Motor de acessibilidade inválido.");
  expect(browser.browserType().name()).toBe(name);
}, 35000);
afterAll(async () => { await browser?.close(); }, 20000);

// Área útil equivalente a uma tela de 1440 × 1080 a 200%, ou telefone de
// 360 px. O zoom da partitura é testado separadamente com os controles reais.
async function scene(action: (page: Page) => Promise<void>, touch = false) {
  const context = await browser.newContext({
    hasTouch: touch, deviceScaleFactor: 2, locale: "pt-BR",
    viewport: touch ? { width: 360, height: 800 } : { width: 720, height: 540 },
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.setDefaultTimeout(6000);
  try {
    const file = resolve("dist/index.html");
    if (browser.browserType().name() === "chromium") {
      await page.goto(pathToFileURL(file).href);
    } else {
      // O armazenamento em file: varia por motor. Entregar o mesmo HTML em
      // uma origem local interceptada e recusar qualquer requisição externa.
      const url = "http://127.0.0.1/";
      await context.route(/^https?:\/\//, route => route.request().url() === url
        ? route.fulfill({ path: file, contentType: "text/html; charset=utf-8" })
        : route.abort());
      await page.goto(url);
    }
    await page.locator(".staff svg").first().waitFor();
    if (browser.browserType().name() === "chromium") await context.setOffline(true);
    // O bloqueio HTTP acima preserva os objetos blob: de arquivos e workers locais.
    await action(page);
    expect(errors).toEqual([]);
  } catch (error) {
    if (process.env.SOLANO_ACESSO) {
      const state = await page.evaluate(() => ({
        focus: document.activeElement?.tagName,
        dialog: document.querySelector("dialog[open]")?.getAttribute("aria-label"),
        issues: Array.from(document.querySelectorAll('dialog [role="alert"]'), item => item.textContent),
      }));
      console.info("SM_FALHA", JSON.stringify(state), errors);
    }
    throw error;
  } finally {
    await context.close();
  }
}

async function check(page: Page, name: string) {
  const report = await audit(page, name);
  expect(report.browserName).toBe(process.env.SOLANO_ACESSO ?? "chromium");
  expect(report.language).toBe("pt-BR");
  expect(report.passed.length).toBeGreaterThan(0);
  expect.soft(report.violations, name).toEqual([]);
  expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), name).toBe(0);
}

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const dialog = (page: Page, name: string) => page.getByRole("dialog", { name, exact: true });
async function current(page: Page) {
  return parseProject(await page.evaluate(() =>
    JSON.parse(localStorage.getItem("solano:obra:" + localStorage.getItem("solano:atual"))!).project));
}

async function focus(target: Locator, description: string) {
  const state = await target.evaluate(el => {
    const box = el.getBoundingClientRect();
    const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    const style = getComputedStyle(el);
    return {
      active: document.activeElement === el,
      visible: el.matches(":focus-visible") &&
        ((style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0) || style.boxShadow !== "none"),
      uncovered: el.contains(hit),
    };
  });
  expect.soft(state, description).toEqual({ active: true, visible: true, uncovered: true });
}

// Não usar focus() nem clicar antes de pressionar uma tecla. A sequência de Tab
// precisa chegar ao controle e deixá-lo à vista sem rolagem programática.
async function tab(page: Page, target: Locator) {
  await target.waitFor();
  const path: string[] = [];
  for (let n = 0; n < 80; n++) {
    const step = await target.evaluate(el => {
      const active = document.activeElement;
      if (active === el) return null;
      const order = [...document.querySelectorAll("button,input,select,textarea,a[href],[tabindex]")];
      return active?.tagName + "@" + order.indexOf(active!);
    });
    if (step === null) {
      await focus(target, String(target));
      return;
    }
    path.push(step);
    await page.keyboard.press("Tab");
  }
  throw new Error("Controle fora da sequência de Tab — " + target + ". Percurso " + path.join(", "));
}

async function enter(page: Page, target: Locator) {
  await tab(page, target);
  await page.keyboard.press("Enter");
}

async function duet(page: Page) {
  await enter(page, button(page, "Nova partitura"));
  const form = dialog(page, "Nova partitura");
  await tab(page, form.getByRole("textbox", { name: "Título" }));
  await page.keyboard.type("Dueto local");
  const instrument = form.getByRole("combobox", { name: "Instrumento" });
  await tab(page, instrument);
  await page.keyboard.press("Home");
  expect(await instrument.inputValue()).toBe("duet");
  await enter(page, button(page, "Criar partitura"));
  await form.waitFor({ state: "hidden" });
  await button(page, "Dueto local").first().waitFor();
}

export { scene, check, button, dialog, current, focus, tab, enter, duet };
