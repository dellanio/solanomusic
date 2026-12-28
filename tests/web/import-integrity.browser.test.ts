import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { strFromU8, strToU8 } from "fflate";
import { chromium } from "playwright-core";
import { expect, test } from "vitest";
import { midiSample } from "../workers/import/midi-sample";
import { bundle, ornament, rest } from "../workers/xml/samples";

test("SM-43/46/48 · conferir o original e cancelar MIDI e MXL em uma sessão local sem rede", async () => {
  const browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" },
  );
  try {
    const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
    const requests: string[] = [];
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.setDefaultTimeout(8000);
    await page.goto(pathToFileURL(resolve("dist/index.html")).href);
    await page.locator(".staff svg").first().waitFor();
    await page.context().setOffline(true);
    page.on("request", request => { if (/^https?:/.test(request.url())) requests.push(request.url()); });
    const saved = () => page.evaluate(() => Object.entries(localStorage).filter(([key]) =>
      key.startsWith("solano:obra:") || key === "solano:atual").sort());
    const button = (name: string) => page.getByRole("button", { name, exact: true }).first();
    const choose = async (name: string, data: Uint8Array) => {
      await page.locator("input[type=file]").setInputFiles({ name, mimeType: "application/octet-stream", buffer: Buffer.from(data) });
      await page.locator("dialog").waitFor();
    };
    async function source(name: string, bytes: Uint8Array) {
      const [file] = await Promise.all([page.waitForEvent("download"), button("Baixar original").click()]);
      expect(file.suggestedFilename()).toBe(name);
      expect(await readFile(await file.path())).toEqual(Buffer.from(bytes));
    }
    const before = await saved();
    const midi = midiSample(1, [], 1);
    await choose("conjunto.midi", midi);
    const grid = page.getByRole("combobox", { name: "Quantização MIDI" });
    await grid.selectOption("12");
    await page.waitForFunction(() =>
      document.querySelector<HTMLSelectElement>('[aria-label="Quantização MIDI"]')?.value === "12");
    await source("conjunto.midi", midi);
    const [file] = await Promise.all([page.waitForEvent("download"), button("Baixar relatório").click()]);
    const review = JSON.parse(await readFile(await file.path(), "utf8"));
    expect(review).toMatchObject({ grid: 12, version: "1", ppq: 96 });
    expect(review.tracks).toMatchObject([{ notes: 0 }, { channels: [1], notes: 3 }]);
    await page.keyboard.press("Escape");
    await page.locator("dialog").waitFor({ state: "hidden" });
    expect(await saved()).toEqual(before);

    // A pausa solta não pode desaparecer num resultado aparentemente válido.
    const mixed = bundle(strToU8(strFromU8(ornament).replace("</part>", rest + "</part>")));
    await choose("estrutura.mxl", mixed);
    await page.locator("dialog [role=alert], dialog [aria-label='Prévia da importação']").first().waitFor();
    await source("estrutura.mxl", mixed);
    expect(await page.locator("dialog").innerText()).toContain("422");
    expect(await button("Abrir cópia").count()).toBe(0);
    await button("Cancelar").click();
    expect(await saved()).toEqual(before);
    expect(requests).toEqual([]);
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
}, 45000);
