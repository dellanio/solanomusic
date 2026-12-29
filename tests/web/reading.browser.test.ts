import { mkdir } from "node:fs/promises";
import { expect, test } from "vitest";
import type { Page } from "playwright-core";
import { createScore, writeAt } from "../../src/web/music";
import { button, check, current, dialog, scene } from "./accessible";
import { openStored } from "./stored-project";

async function start(page:Page) {
  const p=createScore("Leitura sem arraste",["clarinet","flute"],2);
  const bars=p.score.parts[0]!.measures;
  const voice=bars[0]!.voices[0]!;
  const first=writeAt(voice,[0,1],[1,4],60);
  Object.assign(voice.events[0]!,{marks:["accent","mf"],lyrics:["Sol","Mar"],chord:"C/G",text:"Com leveza"});
  const next=writeAt(bars[1]!.voices[0]!,[0,1],[1,2],65);
  await openStored(page,p);
  await page.locator('[data-event-id="'+first+'"]').first().waitFor();
  return {p,first,next};
}

test("SM-57 · percorrer a partitura em texto e voltar ao evento escolhido com a revisão intacta",()=>scene(async page=>{
  const {p,next}=await start(page);
  await button(page,"Eventos e propriedades").tap();
  const panel=dialog(page,"Eventos e propriedades");
  const info=panel.getByRole("region",{name:"Evento em foco"});
  const summary=await info.innerText();
  for (const detail of ["Clarinete","Compasso 1","Tempo 1","Voz 1","Ré4","Dó4","Semínima","Acento","Sol","Mar","D/A","Com leveza"])
    expect(summary,detail).toContain(detail);
  await check(page,"leitura-360");
  await mkdir("build/qa",{recursive:true});
  await page.screenshot({path:"build/qa/eventos-360.png",scale:"css"});
  await button(page,"Próximo evento").tap();
  expect(await info.innerText()).toContain("Pausa");
  await button(page,"Próximo evento").tap();
  expect(await info.innerText()).toContain("Compasso 2");
  await button(page,"Ir para este evento").tap();
  await panel.waitFor({state:"hidden"});
  expect(await page.locator(".position").innerText()).toContain("Compasso 2");
  await page.keyboard.press("ArrowUp");
  const edited=await current(page);
  expect(edited.score.parts[0]!.measures[1]!.voices[0]!.events[0]).toMatchObject({id:next,midi:66});
  await page.keyboard.press("Control+z");
  expect(await current(page)).toEqual(p);
},true),42000);

test("SM-57 · Enter numa nota selecionada abre propriedades e Esc retorna à pauta",()=>scene(async page=>{
  await page.setViewportSize({width:1440,height:900});
  const {p,first}=await start(page);
  await button(page,"Selecionar").click();
  await page.locator('[data-event-id="'+first+'"]').first().click();
  const staff=page.locator(".staff").first();
  await staff.focus();
  await page.keyboard.press("Enter");
  const panel=dialog(page,"Eventos e propriedades");
  await panel.waitFor();
  await panel.getByLabel("Pauta para leitura",{exact:true}).selectOption(p.score.parts[1]!.id);
  expect(await panel.getByRole("region",{name:"Evento em foco"}).innerText()).toContain("Flauta");
  await check(page,"leitura-1440");
  await mkdir("build/qa",{recursive:true});
  await page.screenshot({path:"build/qa/eventos-1440.png",scale:"css"});
  await page.keyboard.press("Escape");
  await panel.waitFor({state:"hidden"});
  expect(await staff.evaluate(n=>n===document.activeElement)).toBe(true);
  expect(await current(page)).toEqual(p);
}),36000);
