import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, type Page } from "playwright-core";
import { expect, test } from "vitest";
import { parseProject, writeProject } from "../../src/core/archive";
import { createScore, writeAt } from "../../src/web/music";

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true }).first();
async function saved(page: Page) {
  const project = parseProject(await page.evaluate(() =>
    JSON.parse(localStorage.getItem("solano:obra:" + localStorage.getItem("solano:atual"))!).project));
  return project.score.parts[0]!.measures[0]!.voices[0]!.events[0]!;
}

// Conferir a linha pelo desenho do SVG. Um atributo com o número esperado
// poderia estar correto enquanto a casa estivesse sobre outra corda.
async function strings(page: Page) {
  return page.locator("[data-tab-event]").evaluateAll(cells => cells.map(cell => {
    const y = Number(cell.getAttribute("y"));
    const lines = Array.from(cell.closest("g")!.querySelectorAll("line"))
      .filter(line => line.getAttribute("y1") === line.getAttribute("y2"));
    const distance = lines.map(line => Math.abs(Number(line.getAttribute("y1")) - y));
    return { string: distance.indexOf(Math.min(...distance)) + 1, fret: cell.textContent };
  }).sort((a, b) => a.string - b.string));
}

test("M07 a TAB desenha cada escolha e conserva a última ao retirar outra altura", async () => {
  const p = createScore("Posições do acorde", "guitar", 1);
  const v = p.score.parts[0]!.measures[0]!.voices[0]!;
  writeAt(v, [0, 1], [1, 4], 60);
  Object.assign(v.events[0]!, {
    tab: { string: 4, fret: 10 }, extra: [64, 67],
    extraTabs: [{ string: 1, fret: 0 }, { string: 3, fret: 12 }],
  });
  const bytes = await writeProject(p);
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    page.setDefaultTimeout(5000);
    const errors: string[] = [];
    page.on("pageerror", err => errors.push(err.message));
    await page.goto(pathToFileURL(resolve("dist/index.html")).href);
    await button(page, "Abrir biblioteca").click();
    await page.locator("input[type=file]").setInputFiles({
      name: "acorde.solano", mimeType: "application/octet-stream", buffer: Buffer.from(bytes),
    });
    await page.locator("[data-tab-event]").nth(2).waitFor();
    expect.soft(await strings(page)).toEqual([
      { string: 1, fret: "0" }, { string: 3, fret: "12" }, { string: 4, fret: "10" },
    ]);

    await button(page, "Afinação e TAB").click();
    await page.locator('select[name="pos-2"]').selectOption("2");
    await button(page, "Confirmar").click();
    expect(await saved(page)).toMatchObject({ extraTabs: [{ string: 1, fret: 0 }, { string: 2, fret: 8 }] });
    expect.soft(await strings(page)).toEqual([
      { string: 1, fret: "0" }, { string: 2, fret: "8" }, { string: 4, fret: "10" },
    ]);
    await mkdir("build/qa", { recursive: true });
    await page.screenshot({ path: "build/qa/tab-acorde.png", animations: "disabled" });

    await button(page, "Formar acorde").click();
    await button(page, "Confirmar").click();
    expect(await page.locator('dialog [role="alert"]').allTextContents()).toEqual([]);
    expect(await saved(page)).toMatchObject({ extra: [67], extraTabs: [{ string: 2, fret: 8 }] });
    await page.keyboard.press("Control+k");
    await page.getByRole("searchbox", { name: "Pesquisar símbolo" }).fill("Transpor");
    await button(page, /^Transpor /).click();
    await button(page, "Confirmar").click();
    expect(await page.locator('dialog [role="alert"]').allTextContents()).toEqual([]);
    expect(await saved(page)).toMatchObject({
      midi: 62, tab: { string: 4, fret: 12 }, extra: [69], extraTabs: [{ string: 2, fret: 10 }],
    });
    await page.reload();
    await page.locator("[data-tab-event]").nth(1).waitFor();
    expect(await strings(page)).toEqual([{ string: 2, fret: "10" }, { string: 4, fret: "12" }]);
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
}, 50000);
