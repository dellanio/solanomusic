import { mkdir } from "node:fs/promises";
import { expect, test } from "vitest";
import { parseProject } from "../../src/core/archive";
import ensemble from "../fixtures/ensemble.json";
import { current, scene } from "./accessible";
import { openStored } from "./stored-project";

for (const width of [360, 1440]) test("SM-36 · rótulos da grade antiga em " + width, () => scene(async page => {
  const p = parseProject(structuredClone(ensemble));
  p.instruments[2]!.name = "Flauta de estudo";
  p.instruments[3]!.abbr = "P. 2";
  await page.setViewportSize({ width, height: width === 360 ? 800 : 960 });
  await openStored(page, p);
  const row = page.locator(".workspace .system").first();
  const labels = row.locator(".part-name");
  await labels.first().waitFor();
  await page.evaluate(() => document.fonts.ready.then(() =>
    new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))));
  await mkdir("build/qa", { recursive: true });
  await page.screenshot({ path: "build/qa/rotulos-" + width + ".png", scale: "css" });
  expect((await labels.allTextContents()).slice(0, 4)).toEqual(["Cl. Si♭", "Sax a.", "Flauta de estudo", "P. 2"]);
  expect(await labels.first().getAttribute("aria-label")).toBe("Selecionar Clarinete em Si♭");
  expect(await labels.nth(1).getAttribute("title")).toBe("Sax alto em Mi♭");
  expect(await current(page)).toEqual(p);
}, true), 30000);
