import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, type Browser, type Locator, type Page } from "playwright-core";
import { afterAll, beforeAll, expect, test } from "vitest";
import { parseProject } from "../../src/core/archive";
import { audit } from "../../tools/qa/acesso";

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
}, 35000);
afterAll(async () => { await browser?.close(); }, 20000);

// Área útil equivalente a uma tela de 1440 × 1080 a 200%, ou telefone de
// 360 px. O zoom da partitura é testado separadamente com os controles reais.
async function scene(action: (page: Page) => Promise<void>, touch = false) {
  const page = await browser.newPage({
    hasTouch: touch, deviceScaleFactor: 2, locale: "pt-BR",
    viewport: touch ? { width: 360, height: 800 } : { width: 720, height: 540 },
  });
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.setDefaultTimeout(6000);
  try {
    await page.goto(pathToFileURL(resolve("dist/index.html")).href);
    await page.locator(".staff svg").first().waitFor();
    await page.context().setOffline(true);
    await action(page);
    expect(errors).toEqual([]);
  } finally {
    await page.close();
  }
}

async function check(page: Page, name: string) {
  const report = await audit(page, name);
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
  for (let n = 0; n < 80; n++) {
    if (await target.evaluate(el => document.activeElement === el)) {
      await focus(target, String(target));
      return;
    }
    await page.keyboard.press("Tab");
  }
  throw new Error("Controle fora da sequência de Tab — " + target);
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

test("SM-57 criar dueto e conferir pelo teclado a altura escrita e o som real", () => scene(async page => {
  await duet(page);
  const part = page.getByRole("button", { name: /Selecionar Clarinete/ }).first();
  await enter(page, part);
  expect(await part.getAttribute("aria-pressed")).toBe("true");
  await page.keyboard.press("d");
  const pitch = dialog(page, "Inserir nota");
  expect(await pitch.ariaSnapshot()).toContain("Ré4");
  await page.keyboard.press("Enter");
  await pitch.waitFor({ state: "hidden" });
  expect((await current(page)).score.parts[1]!.measures[0]!.voices[0]!.events[0]).toMatchObject({ midi: 60 });
  const regions = await page.locator('[aria-live="polite"], [role="status"]').all();
  const announcement = (await Promise.all(regions.map(region => region.ariaSnapshot()))).join(" ");
  expect.soft(announcement).toMatch(/Clarinete/);
  expect.soft(announcement).toContain("Ré4");
  expect.soft(announcement).toContain("Dó4");
  await check(page, "dueto");
}), 35000);

test("SM-57 alterar e desfazer um acento por toque, sem arraste, a 200%", () => scene(async page => {
  async function tap(control: Locator) {
    const box = await control.boundingBox();
    expect(box?.width, String(control)).toBeGreaterThanOrEqual(44);
    expect(box?.height, String(control)).toBeGreaterThanOrEqual(44);
    await control.tap();
  }
  await tap(button(page, "Página"));
  for (let i = 0; i < 10; i++) await tap(button(page, "Ampliar"));
  await dialog(page, "Página e exercícios").getByText("Zoom 200%", { exact: true }).waitFor();
  await tap(button(page, "Fechar"));
  const tab = page.getByRole("tab", { name: "Sinais", exact: true });
  await tap(tab);
  expect(await tab.getAttribute("aria-selected")).toBe("true");
  const accent = button(page, "Acento");
  await tap(accent);
  expect(await accent.getAttribute("aria-pressed")).toBe("true");
  await check(page, "paleta");
  await tap(button(page, "Desfazer"));
  expect(await accent.getAttribute("aria-pressed")).toBe("false");
}, true), 35000);

test("SM-57 isolar o clarinete e devolver o foco ao fechar a mixagem", () => scene(async page => {
  await duet(page);
  const mixer = button(page, "Mixagem");
  await enter(page, mixer);
  const panel = dialog(page, "Mixagem");
  const second = panel.getByRole("group", { name: /Clarinete/ });
  const solo = second.getByRole("checkbox", { name: "Solo 2" });
  await tab(page, solo);
  await page.keyboard.press("Space");
  expect(await solo.isChecked()).toBe(true);
  await check(page, "mixagem");
  await enter(page, button(page, "Confirmar"));
  await panel.waitFor({ state: "hidden" });
  await focus(mixer, "Retorno após confirmar a mixagem");
  await enter(page, mixer);
  expect(await solo.isChecked()).toBe(true);
  await page.keyboard.press("Escape");
  await panel.waitFor({ state: "hidden" });
  await focus(mixer, "Retorno após cancelar a mixagem");
}), 35000);

test("SM-57 escolher MIDI pelo teclado, mudar a quantização e revisar antes de abrir", () => scene(async page => {
  await enter(page, button(page, "Minhas partituras"));
  const library = dialog(page, "Minhas partituras");
  // A interceptação do seletor é assíncrona no Chromium. Registrá-la antes
  // de percorrer os controles garante que Enter seja o único acionamento.
  const pending = page.waitForEvent("filechooser", { timeout: 15000 });
  const [choose] = await Promise.all([pending, enter(page, library.getByRole("button", { name: /Importar MusicXML/ }))]);
  const data = Buffer.from([77,84,104,100,0,0,0,6,0,0,0,1,0,96,77,84,114,107,0,0,0,12,
    0,0x90,60,77,32,0x80,60,0,0,0xff,47,0]);
  await choose.setFiles({ name: "nota.mid", mimeType: "audio/midi", buffer: data });
  const panel = dialog(page, "Importar partitura");
  const preview = panel.getByRole("region", { name: "Prévia da importação" });
  const grid = preview.getByRole("combobox", { name: "Quantização MIDI" });
  await tab(page, grid);
  await page.keyboard.press("ArrowUp");
  await preview.getByText(/Nenhum ataque ou fim/).waitFor();
  expect(await grid.inputValue()).toBe("12");
  await focus(grid, "Revisão da quantização com a nova grade");
  expect(await preview.getByRole("img", { name: /compasso 1.*Dó4/ }).count()).toBe(1);
  await check(page, "importacao");
  await enter(page, button(page, "Abrir cópia"));
  await panel.waitFor({ state: "hidden" });
  expect((await current(page)).score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({ duration: [1, 12] });
}), 35000);

test("SM-57 localizar a exportação e baixar MIDI sem ponteiro", () => scene(async page => {
  await enter(page, button(page, "Exportar"));
  const panel = dialog(page, "Exportar");
  const midi = panel.getByRole("button", { name: "Baixar MIDI", exact: true });
  await tab(page, midi);
  await check(page, "exportacao");
  const [download] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("Enter")]);
  const file = await readFile(await download.path());
  expect(file.subarray(0, 4).toString()).toBe("MThd");
  expect(download.suggestedFilename()).toMatch(/\.mid$/i);
}), 35000);
