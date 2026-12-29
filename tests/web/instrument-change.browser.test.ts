import { mkdir } from "node:fs/promises";
import type { Page } from "playwright-core";
import { expect, test } from "vitest";
import { createScore, writeAt } from "../../src/web/music";
import { button, check, current, dialog, scene } from "./accessible";
import { openStored, reloadStored } from "./stored-project";

async function setup(page:Page,key:string) {
  const p=createScore("Troca de leitura",key,1);
  const v=p.score.parts[0]!.measures[0]!.voices[0]!;
  writeAt(v,[0,1],[1,4],key==="guitar" ? 40 : 60);
  if (key==="guitar") Object.assign(v.events[0]!,{tab:{string:6,fret:0}});
  else Object.assign(v.events[0]!,{chord:"C/E",lyrics:["Luz"]});
  await openStored(page,p);
  await page.locator(".staff svg").first().waitFor();
  await button(page,"Instrumentos").first().click();
  const panel=dialog(page,"Instrumentos");
  const instrument=panel.locator("select[name=instrument]");
  await instrument.selectOption("flute");
  const preview=panel.getByRole("region",{name:"Prévia da troca"});
  expect(await preview.count(),"É preciso conferir a troca antes da gravação").toBe(1);
  const choice=panel.locator("select[name=keep]");
  const consent=panel.getByRole("checkbox",{name:/Confirmo a troca/});
  return {p,panel,choice,preview,consent};
}

async function revision(page:Page,id:string,r:number) {
  await page.waitForFunction(({id,r})=>{
    const raw=localStorage.getItem("solano:obra:"+id);
    return raw && JSON.parse(raw).project.score.revision===r;
  },{id,r});
  return current(page);
}

test("SM-36 · conferir som e escrita, mudar a escolha e gravar em um passo reversível",()=>scene(async page=>{
  await page.setViewportSize({width:1440,height:1000});
  const {p,panel,choice,preview,consent}=await setup(page,"clarinet");
  expect(await choice.inputValue()).toBe("concert");
  expect(await preview.innerText()).toMatch(/escrita.*Ré4.*Dó4/i);
  await choice.selectOption("written");
  expect(await preview.innerText()).toMatch(/som real.*Dó4.*Ré4/i);
  expect(await preview.innerText()).toMatch(/C\/E.*D\/F#/);
  await button(page,"Confirmar").click();
  expect(await panel.isVisible()).toBe(true);
  expect(await current(page)).toEqual(p);
  await consent.check();
  await choice.selectOption("concert");
  await choice.selectOption("written");
  expect(await consent.isChecked()).toBe(false);
  await consent.check();
  await preview.scrollIntoViewIfNeeded();
  await mkdir("build/qa",{recursive:true});
  await page.screenshot({path:"build/qa/troca-instrumento-1440.png",scale:"css",animations:"disabled"});
  await button(page,"Confirmar").click();
  await panel.waitFor({state:"hidden"});
  const changed=await revision(page,p.score.id,1);
  expect(changed.score.parts[0]!.instrumentId).toBe("flute");
  expect(changed.score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({
    midi:62,chord:"D/F#",lyrics:["Luz"],duration:[1,4],
  });
  await page.locator(".staff").first().focus();
  await page.keyboard.press("Control+z");
  expect(await revision(page,p.score.id,0)).toEqual(p);
  await page.keyboard.press("Control+y");
  expect(await revision(page,p.score.id,1)).toEqual(changed);
  await reloadStored(page,p.score.id);
  await page.locator(".staff svg").first().waitFor();
  expect(await current(page)).toEqual(changed);
}),35000);

test("SM-36 · a troca de violão para flauta em 360 px avisa sobre extensão e perda da TAB",()=>scene(async page=>{
  const {p,panel,preview,consent}=await setup(page,"guitar");
  expect(await preview.innerText()).toMatch(/extensão.*absolut/i);
  expect(await preview.innerText()).not.toMatch(/extensão sugerida · 0/i);
  expect(await preview.innerText()).toMatch(/TAB/);
  expect(await consent.isChecked()).toBe(false);
  await preview.scrollIntoViewIfNeeded();
  expect(await panel.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await check(page,"troca-instrumento-360");
  await mkdir("build/qa",{recursive:true});
  await page.screenshot({path:"build/qa/troca-instrumento-360.png",scale:"css"});
  await button(page,"Cancelar").click();
  await panel.waitFor({state:"hidden"});
  expect(await current(page)).toEqual(p);
},true),35000);
