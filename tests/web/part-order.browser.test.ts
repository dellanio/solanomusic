import { mkdir } from "node:fs/promises";
import type { Page } from "playwright-core";
import { expect, test } from "vitest";
import { createScore, writeAt } from "../../src/web/music";
import { button,check,current,dialog,scene } from "./accessible";
import { openStored,reloadStored } from "./stored-project";

async function setup(page:Page) {
  const p=createScore("Formação da turma",["flute","clarinet","piano"],2);
  const [a,b,c]=p.score.parts;
  writeAt(a!.measures[0]!.voices[0]!,[0,1],[1,4],60);
  writeAt(b!.measures[1]!.voices[1]!,[0,1],[1,4],64);
  writeAt(c!.staves![0]!.measures[1]!.voices[0]!,[1,4],[1,4],48);
  p.score.players=[{id:"solista",name:"Madeiras"}];
  a!.measures[0]!.players=[{playerId:"solista",from:[0,1],to:[1,1]}];
  p.layouts.breaks=a!.measures.map(m=>m.id);
  p.layouts.overrides=[{pageBreaks:[a!.measures[1]!.id]},
    {partId:a!.id,systemBreaks:[a!.measures[1]!.id]}];
  await openStored(page,p);
  await page.locator(".staff svg").first().waitFor();
  await button(page,"Instrumentos").first().click();
  const panel=dialog(page,"Instrumentos");
  const summary=panel.getByText("Ordenar partes",{exact:true});
  expect(await summary.count(),"Ofereça prévia da ordem com e sem arraste").toBe(1);
  await summary.click();
  const handle=button(page,"Mover parte ativa");
  await handle.waitFor();
  const preview=panel.getByRole("region",{name:"Prévia da ordem"});
  const apply=button(page,"Aplicar ordem");
  return {p,panel,handle,preview,apply};
}

async function revision(page:Page,id:string,r:number) {
  await page.waitForFunction(({id,r})=>{
    const raw=localStorage.getItem("solano:obra:"+id);
    return raw && JSON.parse(raw).project.score.revision===r;
  },{id,r});
  return current(page);
}

test("SM-36 · soltar fora da lista não altera a música e confirmar a nova ordem move a parte inteira",()=>scene(async page=>{
  await page.setViewportSize({width:1440,height:1000});
  const {p,panel,handle,preview,apply}=await setup(page);
  await handle.dragTo(panel.locator("input[name=instrumentQuery]"));
  expect(await preview.count()).toBe(0);
  expect(await current(page)).toEqual(p);
  await handle.dragTo(panel.locator('[data-part-target="3"]'));
  await preview.waitFor();
  expect(await preview.innerText()).toMatch(/Clarinete[\s\S]*Piano[\s\S]*Flauta/);
  expect(await current(page)).toEqual(p);
  await apply.scrollIntoViewIfNeeded();
  await mkdir("build/qa",{recursive:true});
  await page.screenshot({path:"build/qa/ordem-1440.png",scale:"css",animations:"disabled"});
  await apply.click();
  const after=await revision(page,p.score.id,1);
  expect(after.score.parts).toEqual([p.score.parts[1],p.score.parts[2],p.score.parts[0]]);
  expect(after.instruments).toEqual(p.instruments);
  expect(after.layouts.breaks).toEqual(p.score.parts[1]!.measures.map(m=>m.id));
  expect(after.layouts.overrides).toEqual([
    {pageBreaks:[p.score.parts[1]!.measures[1]!.id]},p.layouts.overrides![1],
  ]);
  await page.keyboard.press("Escape");
  await panel.waitFor({state:"hidden"});
  await page.locator(".staff").first().focus();
  await page.keyboard.press("Control+z");
  expect(await revision(page,p.score.id,0)).toEqual(p);
  await page.keyboard.press("Control+y");
  expect(await revision(page,p.score.id,1)).toEqual(after);
  await reloadStored(page,p.score.id);
  await page.locator(".staff svg").first().waitFor();
  expect(await current(page)).toEqual(after);
}),35000);

test("SM-36 · setas, Esc e botões de subir e descer permitem revisar a mesma ordem em 360 px",()=>scene(async page=>{
  const {p,panel,handle,preview,apply}=await setup(page);
  await handle.focus();
  await page.keyboard.press("ArrowDown");
  await preview.waitFor();
  const text=await preview.innerText();
  expect(text).toMatch(/Clarinete[\s\S]*Flauta[\s\S]*Piano/);
  await page.keyboard.press("Escape");
  expect(await panel.isVisible()).toBe(true);
  expect(await preview.count()).toBe(0);
  expect(await current(page)).toEqual(p);
  await button(page,"Descer parte").click();
  expect(await preview.innerText()).toEqual(text);
  expect(await current(page)).toEqual(p);
  expect(await panel.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  const space=await panel.getByRole("combobox",{name:"Parte ativa"}).evaluate(async node=>{
    await document.fonts.ready;
    const select=node as HTMLSelectElement;
    const style=getComputedStyle(select);
    const pen=document.createElement("canvas").getContext("2d")!;
    pen.font=style.fontWeight+" "+style.fontSize+" "+style.fontFamily;
    const text=pen.measureText(select.selectedOptions[0]!.text).width;
    // Reservar a seta nativa do Chromium mesmo quando o padding é menor.
    return select.clientWidth-parseFloat(style.paddingLeft)-Math.max(24,parseFloat(style.paddingRight))-text;
  });
  expect(space,"Nome completo da parte ativa em 360 px").toBeGreaterThanOrEqual(0);
  await check(page,"ordem-360");
  await preview.scrollIntoViewIfNeeded();
  const clearance=await panel.evaluate(el=>{
    const actions=el.querySelector(".part-order .ensemble-actions")!.getBoundingClientRect();
    const footer=el.querySelector(".modal-actions")!.getBoundingClientRect();
    return footer.top-actions.bottom;
  });
  expect(clearance,"Ações da prévia de três partes acima do rodapé fixo").toBeGreaterThanOrEqual(6);
  await mkdir("build/qa",{recursive:true});
  await page.screenshot({path:"build/qa/ordem-360.png",scale:"css"});
  await apply.click();
  const after=await revision(page,p.score.id,1);
  expect(after.score.parts).toEqual([p.score.parts[1],p.score.parts[0],p.score.parts[2]]);
  await button(page,"Subir parte").click();
  expect(await preview.innerText()).toMatch(/Flauta[\s\S]*Clarinete[\s\S]*Piano/);
  await button(page,"Cancelar movimento").click();
  expect(await current(page)).toEqual(after);
  await handle.focus();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  const restored=await revision(page,p.score.id,2);
  expect(restored.score.parts).toEqual(p.score.parts);
  expect(restored.layouts).toEqual(p.layouts);
},true),35000);
