import { writeProject, readProject } from "../../src/core/archive";
import { mkdir, readFile, writeFile } from "node:fs/promises";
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
async function download(page:Page,name:string | RegExp) {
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
  const pdf=await download(page,/^Baixar PDF,/);
  expect(pdf.name).toContain("Resposta");
  const single=await PDFDocument.load(pdf.bytes);
  expect(single.getPageCount()).toBe(1);
  expect(single.getTitle()).toContain("Resposta");
  await writeFile("build/qa/trecho.pdf",pdf.bytes);
  await button(page,"Exportar").click();
  const full=await download(page,/^Baixar PDF,/);
  const all=await PDFDocument.load(full.bytes);
  expect(all.getPageCount()).toBe(1);
  expect(all.getTitle()).toContain("Quatro motivos");
  await writeFile("build/qa/exercicios.pdf",full.bytes);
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
  await writeFile("build/qa/trecho.png",png.bytes);
  await button(page,"Ouvir exercício 5").tap();
  await settings.waitFor({state:"hidden"});
  await button(page,"Pausar").waitFor();
},true),55000);

test("SM-20 importar compassos como cópia independente preserva a origem e o arquivo nativo completo",()=>scene(async page=>{
  const {list}=await start(page);
  const before=await current(page);
  const source=structuredClone(before);
  source.score.id=crypto.randomUUID();
  source.score.revision=18;
  source.score.title="Exemplo de outra aula";
  await list.getByText("Copiar compassos",{exact:true}).click();
  const uploader=list.getByLabel("Outro projeto .solano",{exact:true});
  await uploader.setInputFiles({name:"origem.solano",mimeType:"application/octet-stream",
    buffer:Buffer.from(await writeProject(source))});
  await list.getByText("Exemplo de outra aula · r18",{exact:true}).waitFor();
  await list.getByLabel("Do compasso",{exact:true}).fill("3");
  await list.getByLabel("Até o compasso",{exact:true}).fill("4");
  await list.getByLabel("Título da cópia",{exact:true}).fill("Revisão");
  await button(page,"Adicionar como exercício").click();
  const after=await current(page);
  expect(after.score.id).toBe(before.score.id);
  expect(after.score.revision).toBe(before.score.revision+1);
  expect(after.layouts.blocks?.at(-1)?.origin).toEqual({scoreId:source.score.id,revision:18,first:3,last:4});
  const ids=after.score.parts.flatMap(part=>part.measures.map(m=>m.id));
  expect(new Set(ids).size).toBe(ids.length);
  await page.keyboard.press("Escape");
  await button(page,"Exportar").click();
  await page.getByLabel("Exercício da exportação",{exact:true}).selectOption("4");
  const file=await download(page,/^Baixar \.solano,/);
  const loaded=await readProject(new Uint8Array(file.bytes));
  if (loaded.status==="unsupported") throw new Error(loaded.message);
  expect(loaded.project).toEqual(after);
}),55000);

test("SM-21 · o quinto exercício é o primeiro excedente e desfazer recompõe a página A4",()=>scene(async page=>{
  await page.setViewportSize({width:1440,height:960});
  const {settings,list}=await start(page);
  const before=await current(page);
  await settings.getByText(/Folha A4.*1 página$/).waitFor();
  await list.getByRole("button",{name:"Duplicar exercício",exact:true}).last().click();
  await settings.getByText(/O exercício 5 é o primeiro a ocupar a página seguinte/).waitFor();
  await settings.getByText(/Folha A4.*2 páginas$/).waitFor();
  await page.keyboard.press("Escape");
  expect(await page.locator(".paper").count()).toBe(2);
  await button(page,"Desfazer").click();
  expect(await current(page)).toEqual(before);
  expect(await page.locator(".paper").count()).toBe(1);
}),42000);
