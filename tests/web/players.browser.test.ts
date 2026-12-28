import { mkdir } from "node:fs/promises";
import type { Page } from "playwright-core";
import { expect, test } from "vitest";
import { createScore, writeAt } from "../../src/web/music";
import { button, check, current, dialog, scene } from "./accessible";
import { openStored, reloadStored } from "./stored-project";

const title = "Músicos e trocas";
async function open(page: Page) {
  await button(page, "Página").click();
  const menu = dialog(page, "Página e exercícios");
  await menu.waitFor();
  const command = menu.getByRole("button", {name:title, exact:true});
  expect(await command.count(), "Ofereça a associação de músicos no painel Página").toBe(1);
  await command.click();
  const panel = dialog(page, title);
  await panel.waitFor();
  const preview = panel.getByRole("region", {name:"Prévia do músico"});
  const review = async () => {
    await button(page,"Ver prévia").click();
    await preview.waitFor();
    expect(await preview.evaluate(el=>el===document.activeElement)).toBe(true);
    return preview.innerText();
  };
  const consent = panel.getByRole("checkbox", {name:/Confirmo os vínculos/});
  const apply = button(page,"Aplicar vínculos");
  const confirm = async () => {
    expect(await apply.isDisabled()).toBe(true);
    await consent.check();
    await apply.click();
    await panel.waitFor({state:"hidden"});
  };
  return {panel,review,consent,apply,confirm};
}

async function revision(page: Page, id: string, value: number) {
  await page.waitForFunction(({id,value}) => {
    const raw = localStorage.getItem("solano:obra:" + id);
    return raw && localStorage.getItem("solano:atual") === id && JSON.parse(raw).project.score.revision === value;
  }, {id,value});
  return current(page);
}

async function start(page: Page, clash: boolean) {
  const p = createScore("Roteiro do dueto",["flute","clarinet"],2);
  const [a,b] = p.score.parts;
  writeAt(a!.measures[0]!.voices[0]!, [0,1], [1,2], 60);
  writeAt(b!.measures[0]!.voices[0]!, clash ? [1,4] : [3,4], [1,4], 60);
  await openStored(page,p);
  await page.locator(".staff svg").first().waitFor();
  expect(await current(page)).toEqual(p);
  const first = await open(page);
  await first.panel.getByLabel("Identificação", {exact:true}).fill("Madeiras 1");
  expect(await first.review()).toMatch(/Madeiras 1.*flauta/i);
  expect(await current(page)).toEqual(p);
  await first.confirm();
  const before = await revision(page,p.score.id,1);
  const next = await open(page);
  await next.panel.getByLabel("Músico", {exact:true}).selectOption({label:"Madeiras 1"});
  await next.panel.getByLabel("Parte", {exact:true}).selectOption(b!.id);
  return {...next,p,before};
}

test("SM-36 · rever a pausa da troca, invalidar a confirmação e restaurar a revisão de cada parte", () => scene(async page => {
  const {p,before,panel,review,consent,apply,confirm} = await start(page,false);
  const report = await review();
  expect(report).toMatch(/Madeiras 1.*trocar para.*clarinete/i);
  expect(report).toMatch(/pausa.*1\/4/i);
  expect(await current(page)).toEqual(before);
  await consent.check();
  await panel.getByLabel("Último compasso",{exact:true}).fill("1");
  expect(await apply.count()).toBe(0);
  await review();
  expect(await consent.isChecked()).toBe(false);
  await confirm();
  const after = await revision(page,p.score.id,2);
  expect(after.score.parts[0]).toEqual(before.score.parts[0]);
  expect(after.score.parts[1]!.measures[0]).toMatchObject({players:[{from:[0,1],to:[1,1]}]});
  expect(after.score.parts[1]!.measures[1]).toEqual(p.score.parts[1]!.measures[1]);
  const messages=page.locator(".paper .player-cue");
  expect(await messages.count()).toBe(2);
  expect(await messages.nth(1).innerText()).toMatch(/Madeiras 1.*trocar para.*clarinete/i);
  await mkdir("build/qa",{recursive:true});
  await page.setViewportSize({width:1440,height:900});
  await page.screenshot({path:"build/qa/musicos-1440.png",scale:"css"});
  await page.getByRole("combobox",{name:"Vista da partitura"}).selectOption(p.score.parts[1]!.id);
  expect(await messages.count()).toBe(1);
  expect(await messages.first().innerText()).toMatch(/trocar para.*clarinete/i);
  await page.locator(".staff").first().focus();
  await page.keyboard.press("Control+z");
  expect(await revision(page,p.score.id,1)).toEqual(before);
  await page.keyboard.press("Control+y");
  expect(await revision(page,p.score.id,2)).toEqual(after);
  await reloadStored(page,p.score.id);
  await page.locator(".staff svg").first().waitFor();
  expect(await current(page)).toEqual(after);
}),35000);

test("SM-36 · a 360 px a prévia explica a sobreposição e protege o projeto", () => scene(async page => {
  const {panel,review,apply,before} = await start(page,true);
  expect(await review()).toMatch(/sobreposição.*compasso 1/i);
  expect(await apply.count()).toBe(0);
  expect(await panel.evaluate(el=>el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await check(page,"musicos-360");
  await mkdir("build/qa",{recursive:true});
  await page.screenshot({path:"build/qa/musicos-360.png",scale:"css"});
  await button(page,"Cancelar").click();
  await panel.waitFor({state:"hidden"});
  expect(await current(page)).toEqual(before);
},true),35000);
