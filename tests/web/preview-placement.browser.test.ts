import { mkdir } from "node:fs/promises";
import { expect, test } from "vitest";
import { createScore, writeAt } from "../../src/web/music";
import { button,check,current,dialog,scene } from "./accessible";
import { openStored } from "./stored-project";

test("SM-10 · as setas em uma pausa antecipam graus na armadura escrita sem criar revisão",()=>scene(async page=>{
  await page.setViewportSize({width:1440,height:900});
  const p=createScore("Graus por teclado","clarinet",1);
  const v=p.score.parts[0]!.measures[0]!.voices[0]!;
  writeAt(v,[0,1],[1,4],62);
  await openStored(page,p);
  await page.locator(".staff").first().focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowUp");
  expect(await current(page),"Apenas a confirmação de altura pode criar revisão").toEqual(p);
  const preview=dialog(page,"Inserir nota");
  expect(await preview.count()).toBe(1);
  const pitch=preview.getByRole("slider",{name:"Altura"});
  expect(await pitch.inputValue()).toBe("66");
  expect(await preview.innerText()).toContain("Fá♯4");
  expect(await preview.innerText()).toContain("Mi4");
  await page.keyboard.press("ArrowUp");
  expect(await pitch.inputValue()).toBe("67");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Escape");
  expect(await current(page)).toEqual(p);
  await page.keyboard.press("ArrowUp");
  await check(page,"prévia-graus");
  await mkdir("build/qa",{recursive:true});
  await page.screenshot({path:"build/qa/grau-1440.png",scale:"css"});
  await page.keyboard.press("Enter");
  const part=await current(page);
  expect(part.score.revision).toBe(1);
  expect(part.score.parts[0]!.measures[0]!.voices[0]!.events[1])
    .toMatchObject({midi:64,start:[1,4],duration:[1,4]});
  await page.keyboard.press("Control+z");
  expect(await current(page)).toEqual(p);
}),39000);

test("SM-10 · mudar a altura por toque conserva a duração e a letra do evento escolhido",()=>scene(async page=>{
  const p=createScore("Conferência móvel","flute",1);
  const bar=p.score.parts[0]!.measures[0]!;
  bar.key="F";
  const v=bar.voices[0]!;
  const id=writeAt(v,[0,1],[1,2],69);
  Object.assign(v.events[0]!,{lyric:"Lá"});
  await openStored(page,p);
  await button(page,"Eventos e propriedades").tap();
  const route=button(page,"Editar altura");
  expect(await route.count(),"É preciso uma alternativa de toque ao arraste").toBe(1);
  await route.tap();
  const preview=dialog(page,"Inserir nota");
  await button(page,"Subir um grau").tap();
  expect(await preview.innerText()).toContain("Si♭4");
  await button(page,"Descer um grau").tap();
  await button(page,"Si").tap();
  expect(await preview.getByRole("slider",{name:"Altura"}).inputValue()).toBe("70");
  await check(page,"prévia-por-toque");
  await mkdir("build/qa",{recursive:true});
  await page.screenshot({path:"build/qa/grau-360.png",scale:"css"});
  expect(await current(page)).toEqual(p);
  await button(page,"Confirmar").tap();
  const result=await current(page);
  expect(result.score.revision).toBe(1);
  expect(result.score.parts[0]!.measures[0]!.voices[0]!.events[0])
    .toMatchObject({id,midi:70,duration:[1,2],lyric:"Lá"});
  await page.keyboard.press("Control+z");
  expect(await current(page)).toEqual(p);
},true),40000);

test("SM-13 · um texto arrastado de outra origem nunca age como um comando de escrita",()=>scene(async page=>{
  await page.setViewportSize({width:1440,height:900});
  const p=createScore("Origem externa","flute",1);
  const id=writeAt(p.score.parts[0]!.measures[0]!.voices[0]!,[0,1],[1,4],65);
  await openStored(page,p);
  const head=page.locator('[data-event-id="'+id+'"]').first();
  await head.evaluate(node=>{
    const rect=node.getBoundingClientRect();
    const dataTransfer=new DataTransfer();
    dataTransfer.setData("text/plain","action-erase");
    node.dispatchEvent(new DragEvent("drop",{dataTransfer,bubbles:true,cancelable:true,
      clientX:rect.x+rect.width/2,clientY:rect.y+rect.height/2}));
  });
  expect(await current(page)).toEqual(p);
}),35000);

test("SM-13 · a prévia de soltar acento acompanha o destino e some ao cancelar",()=>scene(async page=>{
  await page.setViewportSize({width:1440,height:900});
  const p=createScore("Soltar na nota","flute",1);
  const id=writeAt(p.score.parts[0]!.measures[0]!.voices[0]!,[0,1],[1,4],65);
  await openStored(page,p);
  const head=page.locator('[data-event-id="'+id+'"]').first();
  await page.getByRole("tab",{name:"Sinais",exact:true}).first().click();
  const accent=page.locator('[data-command="accent"]').first();
  await accent.hover();
  await page.mouse.down();
  await head.hover();
  await head.hover();
  const target=page.locator('.staff [data-drop-target="'+id+'"]');
  expect(await target.count(),"A pauta precisa indicar o alvo antes do gesto ser confirmado").toBe(1);
  expect(await current(page)).toEqual(p);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await target.waitFor({state:"hidden"});
  expect(await current(page)).toEqual(p);
}),35000);
