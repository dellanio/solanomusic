import { mkdir, readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import { expect, test } from "vitest";
import { button, check, current, dialog, scene } from "./accessible";
import type { Page } from "playwright-core";

async function start(page:Page) {
  await button(page,"Nova partitura").click();
  const panel=dialog(page,"Nova partitura");
  await panel.getByLabel("Título",{exact:true}).fill("Quatro motivos");
  await panel.getByRole("checkbox",{name:"Folha de exercícios"}).check();
  await button(page,"Criar partitura").click();
  await panel.waitFor({state:"hidden"});
  await button(page,"Página").click();
  const settings=dialog(page,"Página e exercícios");
  const list=settings.getByRole("region",{name:"Exercícios da folha"});
  await list.waitFor();
  return {settings,list};
}
async function download(page:Page,name:string) {
  const pending=page.waitForEvent("download");
  await button(page,name).click();
  const result=await pending;
  return {name:result.suggestedFilename(),bytes:await readFile(await result.path())};
}

test("SM-20 mover o quarto exercício pelo teclado ou arrastar só altera a ordem da folha",()=>scene(async page=>{
  await page.setViewportSize({width:1440,height:960});
  const {settings,list}=await start(page);
  const title=list.getByLabel("Título do exercício 4",{exact:true});
  await title.fill("Resposta");
  await list.getByRole("button",{name:"Gravar título 4"}).click();
  const prior=await current(page);
  const ids=prior.layouts.blocks!.map(b=>b.id);
  const handle=list.getByRole("button",{name:"Arrastar exercício 4"});
  await handle.dragTo(list.getByRole("button",{name:"Arrastar exercício 1"}));
  expect((await current(page)).layouts.blocks!.map(b=>b.id)).toEqual([ids[3],ids[0],ids[1],ids[2]]);
  await list.getByLabel("Título do exercício 1",{exact:true}).scrollIntoViewIfNeeded();
  await check(page,"ordem-exercicios");
  await mkdir("build/qa",{recursive:true});
  await page.screenshot({path:"build/qa/exercicios-1440.png",scale:"css"});
  await page.keyboard.press("Escape");
  await page.locator(".exercise-title").filter({hasText:"Resposta"}).first().waitFor();
  await button(page,"Desfazer").click();
  expect((await current(page)).layouts.blocks).toEqual(prior.layouts.blocks);
  await button(page,"Página").click();
  await list.getByRole("button",{name:"Subir",exact:true}).nth(3).press("Enter");
  expect((await current(page)).layouts.blocks!.map(b=>b.id)).toEqual([ids[0],ids[1],ids[3],ids[2]]);
  await page.keyboard.press("Escape");
  await settings.waitFor({state:"hidden"});
  await button(page,"Exportar").click();
  await page.getByLabel("Exercício da exportação",{exact:true}).selectOption("2");
  const pdf=await download(page,"Baixar PDF");
  expect(pdf.name).toContain("Resposta");
  expect((await PDFDocument.load(pdf.bytes)).getPageCount()).toBe(1);
}),55000);

test("SM-20 PNG, cópia de compassos e audição individual com toque em 360 px",()=>scene(async page=>{
  const {list,settings}=await start(page);
  await list.getByText("Copiar compassos",{exact:true}).click();
  await list.getByLabel("Do compasso",{exact:true}).fill("1");
  await list.getByLabel("Até o compasso",{exact:true}).fill("2");
  await list.getByLabel("Título da cópia",{exact:true}).fill("Outra leitura");
  await button(page,"Adicionar como exercício").tap();
  expect((await current(page)).layouts.blocks).toHaveLength(5);
  await list.getByText("Opções do exercício 5",{exact:true}).click();
  await button(page,"Baixar imagem 5").scrollIntoViewIfNeeded();
  await check(page,"imagem-exercicio");
  await mkdir("build/qa",{recursive:true});
  await page.screenshot({path:"build/qa/exercicios-360.png",scale:"css"});
  const png=await download(page,"Baixar imagem 5");
  expect(png.name).toMatch(/Outra leitura.*\.png$/);
  expect([...png.bytes.slice(0,8)]).toEqual([137,80,78,71,13,10,26,10]);
  expect(png.bytes.readUInt32BE(16)).toBeGreaterThan(900);
  expect(png.bytes.length).toBeGreaterThan(4000);
  await button(page,"Ouvir exercício 5").tap();
  await settings.waitFor({state:"hidden"});
  await button(page,"Pausar").waitFor();
},true),55000);
