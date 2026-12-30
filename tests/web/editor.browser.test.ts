import { commands as commandCatalog } from "../../src/web/catalog";
import { chromium } from "playwright-core";
import { expect, test } from "vitest";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

test("editor funciona em arquivo local, com ponteiro e em tela estreita", async () => {
  const browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" },
  );
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(5000);
  try {
    await page.goto(pathToFileURL(resolve("dist/index.html")).href);
    await page.locator(".staff svg").first().waitFor();
    const panel = page.locator('[data-palette="primary"]');
    await panel.getByText("Dinâmica", { exact: true }).first().click();
    await panel.getByRole("button", { name: "Forte", exact: true }).first().click();
    await page.getByRole("button", { name: "Desfazer", exact: true }).click();
    await page.keyboard.press("Control+k");
    await page.locator("[data-palette] input").first().fill("anacruse");
    await page.getByRole("button", { name: /^Anacruse / }).first().click();
    await page.locator("dialog").waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Nova partitura", exact: true }).first().click();
    await page.locator("input[name=title]").fill("Teste de edição");
    await page.getByRole("button", { name: "Criar partitura", exact: true }).click();
    await page.getByText("Teste de edição", { exact: true }).first().waitFor();
    await page.keyboard.press("e");
    await page.keyboard.press("ArrowUp");
    await page.getByText("Mi5", { exact: true }).waitFor();
    await page.keyboard.press("Enter");
    await page.reload();
    await page.getByText("Teste de edição", { exact: true }).first().waitFor();
    await page.setViewportSize({ width: 360, height: 780 });
    await panel.getByText("Notas", { exact: true }).first().waitFor();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
}, 60000);

test("todas as ferramentas estão acessíveis em ambas as paletas e os favoritos ficam fora da obra", async () => {
  const browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" },
  );
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(4500);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    await page.goto(pathToFileURL(resolve("dist/index.html")).href);
    await page.getByRole("button", { name: "Abrir outra paleta" }).click();
    const a = page.locator('[data-palette="primary"]'),
      b = page.locator('[data-palette="secondary"]');
    const commands = new Set<string>();
    for (const panel of [a, b]) {
      expect(await panel.getByRole("tab").count()).toBe(8);
      const available = new Set<string>();
      for (const tab of await panel.getByRole("tab").all()) {
        await tab.click();
        for (const value of await panel
          .locator("[data-command]")
          .evaluateAll((nodes) => nodes.map((n) => n.getAttribute("data-command")!)))
          available.add(value);
      }
      expect(available).toEqual(new Set(commandCatalog.map(entry=>entry.id)));
      if (panel === a) available.forEach((k) => commands.add(k));
      else expect(available).toEqual(commands);
    }
    const sheet = await page.locator(".paper").first().boundingBox();
    expect(sheet!.x + sheet!.width).toBeLessThan((await b.boundingBox())!.x);
    await page.keyboard.press("Alt+2");
    await a.locator('[data-command="accent"]').click({ modifiers: ["Alt"] });
    await b.locator('[data-command="accent"]').waitFor();
    expect(await page.getByRole("button", { name: "Desfazer", exact: true }).isDisabled()).toBe(true);
    const heads = page.locator("[data-event-id]");
    await heads.first().click();
    for (const n of [1, 2, 3]) await heads.nth(n).click({ modifiers: ["Shift"] });
    await b.locator('[data-command="accent"]').dragTo(heads.first());
    const marks = () =>
      page.evaluate(() => {
        const key = localStorage.getItem("solano:atual");
        const part = JSON.parse(localStorage.getItem("solano:obra:" + key)!).project.score.parts[0];
        return part.measures[0].voices[0].events.filter((e: { marks?: string[] }) =>
          e.marks?.includes("accent"),
        ).length;
      });
    expect(await marks()).toBe(4);
    await page.keyboard.press("Control+z");
    expect(await marks()).toBe(0);
    await page.reload();
    await page.locator(".staff svg").first().waitFor();
    await page.keyboard.press("Alt+8");
    await a.locator('[data-command="accent"]').waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await a.getByRole("tab", { name: "Técnica" }).click();
    await a.locator('[data-command="pizz"]').click();
    await heads.first().click();
    for (const cmd of [
      "head-DI",
      "head-X",
      "head-CX",
      "head-SQ",
      "head-TU",
      "head-TD",
      "head-CI",
      "stem-down",
      "stem-up",
      "stem-auto",
      "head-normal",
    ]) {
      await a.locator('[data-command="' + cmd + '"]').click();
      expect(await page.locator(".staff svg").count()).toBe(6);
      expect(await a.locator('[data-command="' + cmd + '"]').getAttribute("aria-pressed")).toBe("true");
    }
    await page.getByRole("button", { name: "Escrita", exact: true }).click();
    expect(await a.count()).toBe(0);
    await page.getByRole("button", { name: "Escrita", exact: true }).click();
    expect(await a.getByRole("tab").count()).toBe(8);
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
}, 60000);

test("impressão A4 e exportação de cópias reais do projeto e de MIDI", async () => {
  const browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" },
  );
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  page.setDefaultTimeout(4500);
  try {
    await page.goto(pathToFileURL(resolve("dist/index.html")).href);
    const button = (name: string | RegExp) => page.getByRole("button", { name, exact: true });
    await page.locator("[data-event-id]").first().click();
    await page.keyboard.press("Alt+3");
    await page.locator('[data-command="mf"]').click();
    for (const [name, header] of [
      [/^Baixar \.solano,/, "PK"],
      [/^Baixar MIDI,/, "MThd"],
    ] as const) {
      await button("Exportar").click();
      const [download] = await Promise.all([page.waitForEvent("download"), button(name).click()]);
      const bytes = await (await import("node:fs/promises")).readFile(await download.path());
      expect(bytes.subarray(0, header.length).toString()).toBe(header);
      if (header === "PK") {
        await button("Abrir biblioteca").click();
        await page.locator("input[type=file]").setInputFiles(await download.path());
        await page.locator("dialog").waitFor({ state: "hidden" });
        await page.locator("[data-event-id]").first().click();
        expect(await page.locator('[data-command="mf"]').getAttribute("aria-pressed")).toBe("true");
      }
    }
    await button("Página").click();
    await button("Duplicar exercício").first().click();
    await page.keyboard.press("Escape");
    expect(await page.locator(".paper").count()).toBe(1);
    await page.setViewportSize({ width: 390, height: 844 });
    const pdf = await page.pdf({ preferCSSPageSize: true });
    expect(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
    expect(pdf.toString("latin1")).toMatch(/\/MediaBox\s*\[0 0 59[456].*? 84[123]/);
  } finally {
    await browser.close();
  }
}, 60000);

test("voz 2 no terceiro tempo a 100% e 200%, inclusive após redistribuir os compassos", async () => {
  const browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" },
  );
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(5000);
  try {
    const button = (name: string | RegExp) => page.getByRole("button", { name, exact: true });
    await page.goto(pathToFileURL(resolve("dist/index.html")).href);
    await button("Nova partitura").first().click();
    await button("Criar partitura").click();
    await page.locator('[data-command="voice-2"]').click();
    for (const zoom of [100, 200]) {
      await page.setViewportSize({ width: 1440, height: 900 });
      if (zoom === 200) for (let i = 0; i < 10; i++) await button("Aumentar zoom").click();
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 900 });
        await page.waitForFunction(
          (n) => document.querySelectorAll(".staff svg").length === n,
          width === 390 ? 4 : 2,
        );
        // O ResizeObserver troca o SVG após a redistribuição. Espere a fonte e
        // a pintura seguinte antes de obter as coordenadas do compasso atual.
        await page.evaluate(async () => {
          await document.fonts.ready;
          await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
        });
        const target = await page.locator("[data-measure-id]").first().evaluate((el) => {
          el.scrollIntoView({ block: "center", inline: "nearest" });
          const box = el.getBoundingClientRect();
          const x = box.left + box.width * 0.57;
          const y = box.top + box.height * 0.56;
          return { x, y, visible: !!document.elementFromPoint(x, y)?.closest(".staff") };
        });
        expect(target.visible).toBe(true);
        await page.mouse.click(target.x, target.y);
        const actual = await page.evaluate(() => {
          const id = localStorage.getItem("solano:atual");
          const voices = JSON.parse(localStorage.getItem("solano:obra:" + id)!).project.score.parts[0]
            .measures[0].voices;
          return voices.map(
            (v: { events: { kind: string; start: number[] }[] }) =>
              v.events.find((e) => e.kind === "note")?.start ?? null,
          );
        });
        expect(actual).toEqual([null, [1, 2], null, null]);
        await button("Desfazer").click();
      }
    }
  } finally {
    await browser.close();
  }
}, 60000);
