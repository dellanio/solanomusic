import { mkdir } from "node:fs/promises";
import type { Page } from "playwright-core";
import { expect, test } from "vitest";
import { createScore,writeAt } from "../../src/web/music";
import { button, current, scene } from "./accessible";
import { openStored } from "./stored-project";

async function setup(page:Page) {
  await page.setViewportSize({width:1440,height:930});
  const p=createScore("Ajustar sem deslocar","clarinet",1);
  const v=p.score.parts[0]!.measures[0]!.voices[0]!;
  const id=writeAt(v,[0,1],[1,4],65);
  Object.assign(v.events[0]!,{lyric:"Um",marks:["accent"]});
  await openStored(page,p);
  const note=page.locator('[data-event-id="'+id+'"]').first();
  const box=(await note.boundingBox())!;
  const x=box.x+box.width/2, y=box.y+box.height/2;
  const lineSpace=box.height/2;
  async function start(dx=0) {
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+dx,y-lineSpace,{steps:5});
  }
  const preview=page.locator("[data-pitch-ghost]");
  return {p,id,note,start,preview};
}

test("SM-10 · mover a altura exige seleção prévia e soltura válida e preserva a sílaba",()=>scene(async page=>{
  const {p,id,note,start,preview}=await setup(page);
  await start();
  expect(await preview.count()).toBe(0);
  await page.mouse.up();
  expect(await current(page)).toEqual(p);
  await note.click();
  await start();
  expect(await preview.count(),"Mostrar uma prévia antes de gravar a nova altura").toBe(1);
  expect(await preview.textContent()).toContain("Si4");
  expect(await current(page)).toEqual(p);
  await mkdir("build/qa",{recursive:true});
  await page.screenshot({path:"build/qa/arraste-altura-1440.png",scale:"css"});
  await page.mouse.up();
  await preview.waitFor({state:"hidden"});
  const edited=await current(page);
  expect(edited.score.revision).toBe(1);
  expect(edited.score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({
    id,midi:69,lyric:"Um",marks:["accent"],duration:[1,4],start:[0,1],
  });
  await button(page,"Desfazer").click();
  expect(await current(page)).toEqual(p);
}),40000);

test("SM-10 · cancelar com Esc, sair do alvo e tentar arrastar em Selecionar continuam sem edição",()=>scene(async page=>{
  const {p,note,start,preview}=await setup(page);
  await note.click();
  await start();
  expect(await preview.count()).toBe(1);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  expect(await preview.count()).toBe(0);
  expect(await current(page)).toEqual(p);
  await note.click();
  await start(110);
  await page.mouse.up();
  expect(await current(page)).toEqual(p);
  await button(page,"Selecionar").click();
  await note.click();
  await start();
  expect(await preview.count()).toBe(0);
  await page.mouse.up();
  expect(await current(page)).toEqual(p);
}),40000);
