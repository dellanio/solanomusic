import { chromium } from "playwright-core";
import { expect, test } from "vitest";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { medium } from "../../tools/qa/medium";

test("SM-58 a grade grande desenha a área visível e permite editar de ponta a ponta", async () => {
  const browser = await chromium.launch(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  try {
    const seed = JSON.stringify({ project: medium(true), updated: 10 });
    await page.addInitScript(entry => {
      localStorage.setItem("solano:obra:qa-media", entry);
      localStorage.setItem("solano:atual", "qa-media");
    }, seed);
    await page.goto(pathToFileURL(resolve("dist/index.html")).href);
    const paper = page.locator(".workspace article.paper");
    const notes = page.locator(".workspace [data-event-id]");
    const first = page.locator('[data-measure-id="m-0-0"]');
    const last = page.locator('[data-measure-id="m-11-119"]');
    await first.first().waitFor({ state: "attached" });
    expect(await paper.count()).toBeGreaterThan(4);
    expect(await notes.count()).toBeLessThan(2500);
    await page.keyboard.press("g");
    await page.locator(".pitch-preview").focus();
    await page.keyboard.press("Enter");
    const read = () => page.evaluate(() => JSON.parse(localStorage.getItem("solano:obra:qa-media")!)
      .project.score.parts[0].measures[0].voices[0].events[0].kind);
    await expect.poll(read).toBe("note");
    await page.keyboard.press("Control+z");
    await expect.poll(read).toBe("rest");
    await page.keyboard.press("Control+Shift+z");
    await expect.poll(read).toBe("note");
    await paper.last().evaluate(el => el.scrollIntoView({ block: "end" }));
    await last.first().waitFor({ state: "attached" });
    await expect.poll(() => notes.count()).toBeLessThan(2500);
    await paper.first().evaluate(el => el.scrollIntoView({ block: "start" }));
    await first.first().waitFor({ state: "attached" });
    expect(await read()).toBe("note");
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
}, 90000);
