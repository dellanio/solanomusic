import { mkdir } from "node:fs/promises";
import type {Page} from "playwright-core";
import { expect,test } from "vitest";
import { createScore, writeAt } from "../../src/web/music";
import { button, check, current, dialog, scene } from "./accessible";
import { openStored, reloadStored } from "./stored-project";

async function setup(page:Page){
  const p=createScore("Escrita pessoal","clarinet",1);
  const event=writeAt(p.score.parts[0]!.measures[0]!.voices[0]!,[0,1],[1,4],60);
  await openStored(page,p);
  const target=page.locator('[data-event-id="'+event+'"]').first();
  await target.waitFor();
  return {p,target};
}
async function keys(page:Page) {
  await button(page,"Minhas partituras, SolanoMusic").click();
  await button(page,"Atalhos e ajuda").click();
  const panel=dialog(page,"Atalhos de escrita");
  await panel.waitFor();
  const editor=button(page,"Personalizar atalhos");
  expect(await editor.count(),"A personalização precisa ser acessível sem teclado físico").toBe(1);
  await editor.click();
  const control=panel.getByLabel("Comando do atalho",{exact:true});
  const key=panel.getByLabel("Tecla do atalho",{exact:true});
  const set=button(page,"Atribuir tecla");
  const enabled=panel.getByRole("checkbox",{name:"Atalhos de caractere"});
  return {panel,control,key,set,enabled};
}
async function close(page:Page){
  await page.keyboard.press("Escape");
  await dialog(page,"Atalhos de escrita").waitFor({state:"hidden"});
}
async function image(page:Page,width:number) {
  await check(page,"atalhos-"+width);
  await mkdir("build/qa",{recursive:true});
  await page.screenshot({path:"build/qa/atalhos-"+width+".png",scale:"css"});
}

test("SM-14 · rejeitar colisão, aplicar o atalho de acento e mostrá-lo na busca sem interferir na digitação",()=>scene(async page=>{
  await page.setViewportSize({width:1440,height:930});
  const {p,target}=await setup(page);
  const {control,key,panel,set}=await keys(page);
  await control.selectOption("accent");
  await key.selectOption("R");
  await set.click();
  expect(await panel.getByRole("alert").innerText()).toMatch(/R.*pausa/i);
  await key.selectOption("P");
  await set.click();
  expect(await panel.getByRole("alert").count()).toBe(0);
  await image(page,1440);
  expect(await current(page)).toEqual(p);
  await close(page);
  await reloadStored(page,p.score.id);
  await target.click();
  await page.keyboard.press("p");
  expect((await current(page)).score.parts[0]!.measures[0]!.voices[0]!.events[0]!.marks).toContain("accent");
  await page.keyboard.press("Control+z");
  expect(await current(page)).toEqual(p);
  await page.keyboard.press("Control+k");
  const field=page.locator("[data-palette] input").first();
  await field.pressSequentially("acento");
  const result=page.locator('[data-command="accent"]').first();
  expect(await result.getAttribute("aria-keyshortcuts")).toBe("P");
  expect(await result.innerText()).toMatch(/Acento.*[\s\S]*P/);
  expect(await result.innerText()).toContain("Seleção");
  await field.press("Escape");
  await page.keyboard.press("Control+k");
  await field.fill("letra");
  await button(page,/^Letra /).first().click();
  const text=dialog(page,"Letra").locator('textarea[name="value"]');
  await text.fill("pa");
  await text.press("p");
  expect(await text.inputValue()).toBe("pap");
  expect(await current(page)).toEqual(p);
  await page.keyboard.press("Escape");
  await keys(page);
  await button(page,"Restaurar atalhos").click();
  await close(page);
  await target.click();
  await page.keyboard.press("p");
  expect(await current(page)).toEqual(p);
}),60000);

test("SM-57 · controle por toque desativa letras, números e pontuação e preserva F2, Ctrl e seleção",()=>scene(async page=>{
  const {p,target}=await setup(page);
  const {control,key,set,enabled}=await keys(page);
  await control.selectOption("accent");
  await key.selectOption("F2");
  await set.tap();
  await enabled.uncheck();
  await image(page,360);
  await close(page);
  await reloadStored(page,p.score.id);
  await target.tap();
  const staff=page.locator(".staff").first();
  await staff.focus();
  await page.keyboard.press("Escape");
  await page.keyboard.press("n");
  expect(await button(page,"Selecionar").getAttribute("aria-pressed")).toBe("true");
  await target.tap();
  for(const key of ["a","Shift+c","r","4","."]) await page.keyboard.press(key);
  expect(await page.locator("dialog[open]").count()).toBe(0);
  expect(await current(page)).toEqual(p);
  await page.keyboard.press("F2");
  expect((await current(page)).score.revision).toBe(1);
  await page.keyboard.press("Control+z");
  expect(await current(page)).toEqual(p);
  await page.keyboard.press("Control+k");
  await page.locator("[data-palette] input").first().waitFor();
},true),47000);
