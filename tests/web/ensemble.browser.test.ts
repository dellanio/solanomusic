import { chromium, type Page } from "playwright-core";
import { expect, test } from "vitest";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { mkdir } from "node:fs/promises";
import { parseProject } from "../../src/core/archive";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).first();
async function start(page: Page, preset: string) {
  await button(page,"Nova partitura").click();
  await page.locator("input[name=title]").fill("Ensaio de câmara");
  await page.locator("select[name=instrument]").selectOption(preset);
  await button(page,"Criar partitura").click();
  await page.getByText("Ensaio de câmara", {exact:true}).first().waitFor();
}
async function current(page: Page) {
  return parseProject(await page.evaluate(() => JSON.parse(localStorage.getItem("solano:obra:" + localStorage.getItem("solano:atual"))!).project));
}
async function screen(page: Page, name: string) {
  await mkdir("build/qa",{recursive:true});
  await page.evaluate(()=>document.fonts.ready.then(()=>undefined));
  await page.screenshot({path:"build/qa/"+name+".png",animations:"disabled"});
}

test("SM-36 grade e parte compartilham a nota do clarinete em todas as larguras", async () => {
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
  const page = await browser.newPage({viewport:{width:1440,height:960}});
  page.setDefaultTimeout(4000);
  const errors:string[] = [];
  page.on("pageerror",e=>errors.push(e.message));
  try {
    await page.goto(pathToFileURL(resolve("dist/index.html")).href);
    await start(page,"duet");
    expect((await current(page)).score.parts).toHaveLength(2);
    const first = page.locator(".system").first();
    await first.locator(".staff svg").nth(1).waitFor();
    await first.getByRole("button",{name:/Selecionar Clarinete/}).click();
    await page.keyboard.press("d");
    await page.keyboard.press("Enter");
    const score = (await current(page)).score;
    expect(score.parts[0]!.measures[0]!.voices[0]!.events[0]!.kind).toBe("rest");
    expect(score.parts[1]!.measures[0]!.voices[0]!.events[0]).toMatchObject({midi:60});
    await page.locator('[aria-label="Vista da partitura"]').selectOption(score.parts[1]!.id);
    expect(await first.locator(".staff").count()).toBe(1);
    await page.locator('[aria-label="Vista da partitura"]').selectOption("");
    await page.reload();
    await first.locator(".staff svg").nth(1).waitFor();
    expect((await current(page)).score).toEqual(score);
    for (const width of [1440,1024,768,360]) {
      await page.setViewportSize({width,height:width===360?800:960});
      await page.evaluate(()=>new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
      expect(await first.locator(".staff svg").count()).toBe(2);
      await screen(page,"dueto-"+width);
    }
    await page.setViewportSize({width:1440,height:960});
    await start(page,"ensemble");
    await first.locator(".staff svg").nth(6).waitFor();
    expect((await current(page)).score.parts).toHaveLength(6);
    await screen(page,"conjunto");
    expect(errors).toEqual([]);
  } finally { await browser.close(); }
},45000);
