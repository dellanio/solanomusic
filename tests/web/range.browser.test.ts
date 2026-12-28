import { mkdir } from "node:fs/promises";
import type { Page } from "playwright-core";
import { expect, test } from "vitest";
import { fraction } from "../../src/core/time";
import { createScore, writeAt } from "../../src/web/music";
import { button, check, current, scene } from "./accessible";
import { openStored } from "./stored-project";

async function sample(page:Page,second=false) {
  const p=createScore("Frase da aula","flute",2);
  const measures=p.score.parts[0]!.measures;
  const ids=measures.flatMap(m=>Array.from({length:4},(_,i)=>
    writeAt(m.voices[0]!,fraction(i,4),[1,4],64+i)));
  const other=second?writeAt(measures[0]!.voices[1]!,[0,1],[1,4],76):"";
  await openStored(page,p);
  const head=(id:string)=>page.locator('[data-event-id="'+id+'"]').first();
  const item=(i:number)=>head(ids[i]!);
  await item(0).waitFor();
  return {p,item,head,other,ids};
}

const count=(page:Page)=>page.locator(".staff-selection rect").count();

test("SM-09 · Shift seleciona o trecho inteiro, recua sobre a mesma origem e atravessa a barra",()=>scene(async page=>{
  await page.setViewportSize({width:1440,height:900});
  const {p,item}=await sample(page);
  await item(1).click();
  await item(5).click({modifiers:["Shift"]});
  expect(await count(page)).toBe(5);
  await page.keyboard.press("Shift+ArrowLeft");
  expect(await count(page)).toBe(4);
  await page.keyboard.press("Shift+ArrowRight");
  expect(await count(page)).toBe(5);
  await item(0).click({modifiers:["Shift"]});
  expect(await count(page)).toBe(2);
  await item(6).click({modifiers:["Control"]});
  expect(await count(page)).toBe(3);
  await item(1).click({modifiers:["Control"]});
  expect(await count(page)).toBe(2);
  expect(await current(page)).toEqual(p);
  await item(6).click();
  await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("Shift+ArrowLeft");
  expect(await count(page)).toBe(4);
  await page.keyboard.press("ArrowUp");
  const pitches=(await current(page)).score.parts[0]!.measures.flatMap(m=>m.voices[0]!.events.map(e=>e.kind==="note"?e.midi:-1));
  expect(pitches).toEqual([64,65,66,68,65,66,67,67]);
  await button(page,"Desfazer").click();
  expect(await current(page)).toEqual(p);
}),45000);

test("SM-09 · clicar diretamente na cabeça da segunda voz muda a seleção e o alvo da edição",()=>scene(async page=>{
  await page.setViewportSize({width:1440,height:900});
  const {head,other,p}=await sample(page,true);
  await head(other).click();
  expect(await page.locator(".position").textContent()).toContain("Voz 2");
  expect(await current(page)).toEqual(p);
  await page.keyboard.press("ArrowUp");
  const after=(await current(page)).score.parts[0]!.measures[0]!;
  expect(after.voices[0]).toEqual(p.score.parts[0]!.measures[0]!.voices[0]);
  expect(after.voices[1]!.events[0]).toMatchObject({id:other,midi:77});
}),45000);

test("SM-09 · dois toques selecionam extremos sem escrever nem deslocar o papel no celular",()=>scene(async page=>{
  const {item,p}=await sample(page);
  const range=button(page,"Selecionar trecho");
  await range.tap();
  await item(4).tap();
  expect(await count(page)).toBe(1);
  await item(1).tap();
  expect(await count(page)).toBe(4);
  expect(await page.locator(".position").textContent()).toContain("4 itens");
  expect(await range.getAttribute("aria-pressed")).toBe("false");
  await check(page,"trecho-360");
  await mkdir("build/qa",{recursive:true});
  await page.screenshot({path:"build/qa/trecho-360.png",scale:"css"});
  await range.tap();
  await item(3).tap();
  await page.keyboard.press("Escape");
  expect(await range.getAttribute("aria-pressed")).toBe("false");
  expect(await current(page)).toEqual(p);
},true),45000);
