import type { Page } from "playwright-core";
import { expect, test } from "vitest";
import { createScore } from "../../src/web/music";
import { button, current, focus, scene } from "./accessible";
import { openStored } from "./stored-project";

async function pending(page: Page) {
  const p=createScore("Aula","flute",2);
  await page.setViewportSize({width:1440,height:960});
  await openStored(page,p);
  await button(page,"Salvo neste navegador").waitFor();
  const other=await page.context().newPage();
  await other.route("**/*",route=>route.fulfill({contentType:"text/html",body:"<!doctype html>"}));
  await other.goto(page.url());
  await other.evaluate(project=>{
    project.score.title="Outra aba";
    project.score.revision++;
    localStorage.setItem("solano:obra:"+project.score.id,JSON.stringify({project,updated:Date.now()}));
  },p);
  await button(page,"Salvar agora").waitFor();
  await other.close();
}

test("SM-27 recusar a restauração não desloca nenhum dos dez marcos locais",()=>scene(async page=>{
  await pending(page);
  await button(page,"Minhas partituras, SolanoMusic").click();
  await button(page,"Histórico").click();
  const history=()=>page.evaluate(()=>Object.entries(localStorage).filter(([key])=>key.startsWith("solano:marcos:")));
  for(let n=0;n<10;n++) await button(page,"Guardar versão").click();
  const before=await history();
  expect(before).toHaveLength(1);
  expect(JSON.parse(before[0]![1])).toHaveLength(10);
  await page.getByRole("button",{name:/Restaurar como cópia/}).last().click();
  await page.getByText(/Salve a edição pendente/).first().waitFor();
  expect((await history())[0]?.[1]===before[0]![1]).toBe(true);
}),35000);

test.each(["Biblioteca","Criação"])("SM-57 salvar por teclado em %s deixa o foco visível",panel=>scene(async page=>{
  await pending(page);
  const library=panel==="Biblioteca";
  await button(page,library?"Minhas partituras, SolanoMusic":"Nova partitura").click();
  if (!library) await button(page,"Criar partitura").click();
  await button(page,"Salvar edição pendente").press("Enter");
  await button(page,"Salvar edição pendente").waitFor({state:"hidden"});
  const target=library?page.locator("dialog .success-message"):page.locator("dialog input[name=title]");
  await target.waitFor();
  await focus(target,panel);
  expect((await current(page)).score.title).toBe("Aula (cópia)");
}),35000);

test("SM-24 o exemplo de ritmo não herda o estado salvo da partitura anterior",()=>scene(async page=>{
  const p=createScore("Minha obra","flute",2);
  await page.setViewportSize({width:1440,height:960});
  await openStored(page,p);
  await button(page,"Minhas partituras, SolanoMusic").click();
  await button(page,"Abrir exemplo de ritmo").click();
  await page.locator("dialog").waitFor({state:"hidden"});
  expect(await button(page,"Salvar agora").isVisible()).toBe(true);
  expect((await current(page)).score.id).toBe(p.score.id);
  await button(page,"Salvar agora").click();
  expect((await current(page)).score.title).toBe("Estudos de ritmo");
}),35000);
