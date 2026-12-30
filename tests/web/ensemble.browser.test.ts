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
      if (width===360) {
        const visible=await first.locator(".staff").nth(1).evaluate(staff=>{
          const box=staff.querySelector("[data-event-id]")!.getBoundingClientRect();
          return staff.contains(document.elementFromPoint(box.left+box.width/2,box.top+box.height/2));
        });
        expect.soft(visible,"A nota do clarinete deve continuar visível acima da bandeja").toBe(true);
        await page.getByRole("navigation",{name:"Ferramentas do projeto"}).getByRole("button",{name:"Escrita",exact:true}).click();
        await screen(page,"dueto-360-aberto");
      }
    }
    await page.setViewportSize({width:1440,height:960});
    await start(page,"ensemble");
    await first.locator(".staff svg").nth(6).waitFor();
    expect((await current(page)).score.parts).toHaveLength(6);
    await screen(page,"conjunto");
    expect(errors).toEqual([]);
  } finally { await browser.close(); }
},45000);

test("SM-36 a SM-42 escrita em etapas, afinação, mapa de bateria, mixer e quebra individual", async()=>{
  const browser = await chromium.launch(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH}:{channel:"chrome"});
  const page = await browser.newPage({viewport:{width:1440,height:960}});
  page.setDefaultTimeout(3500);
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  const click = (name:string) => button(page,name).click();
  try {
    await page.goto(pathToFileURL(resolve("dist/index.html")).href);
    await start(page,"guitar");
    await click("Entrada MIDI");
    await click("Dó 4");
    await click("Fechar");
    await page.locator("[data-tab-event]").first().waitFor();
    expect((await current(page)).score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({midi:60});
    await click("Afinação e TAB");
    await page.locator('[name="tuning-6"]').fill("38");
    await click("Confirmar");
    expect((await current(page)).instruments[0]!.strings?.[5]).toBe(38);
    await click("Instrumentos");
    await page.locator('select[name=action]').selectOption("add");
    await page.locator('input[name=instrumentQuery]').fill("bateria");
    await page.locator('select[name=instrument]').selectOption("kit");
    await click("Confirmar");
    const group=await current(page);
    expect(group.score.parts).toHaveLength(2);
    await click("Mapa de percussão");
    await page.locator('[name=hit]').selectOption("open");
    await click("Pré-escutar golpe");
    expect((await current(page)).score.revision).toBe(group.score.revision);
    await click("Confirmar");
    expect((await current(page)).score.parts[1]!.measures[0]!.voices.flatMap(v=>v.events)).toEqual(
      expect.arrayContaining([expect.objectContaining({midi:46,hit:"open",head:"CX"})]));
    await click("Mixagem");
    await page.getByLabel("Solo 2").check();
    await page.getByLabel("Modo leve").check();
    await screen(page,"mixer");
    await click("Confirmar");
    await click("Mixagem");
    expect(await page.getByLabel("Solo 2").isChecked()).toBe(true);
    await click("Cancelar");
    await page.locator('[aria-label="Vista da partitura"]').selectOption(group.score.parts[0]!.id);
    await click("Página");
    await page.locator('[name="columns"]').fill("2");
    await click("Aplicar diagramação");
    const saved=await current(page);
    expect(saved.layouts.overrides?.[0]).toMatchObject({partId:group.score.parts[0]!.id,columns:2});
    expect(errors).toEqual([]);
  } finally { await browser.close(); }
},45000);
