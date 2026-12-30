import { mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Page } from "playwright-core";
import { expect, test } from "vitest";
import { readProject, writeProject } from "../../src/core/archive";
import { createScore } from "../../src/web/music";
import { button, current, dialog, scene } from "./accessible";
import { openStored, reloadStored } from "./stored-project";

async function tabs(page: Page, title = "Ensaio", beforeOther?: () => Promise<void>) {
  await page.setViewportSize({width:1440,height:960});
  const score = createScore("Ensaio","flute",4);
  score.score.title = title;
  await openStored(page,score);
  await button(page,"Salvo neste navegador").waitFor();
  await beforeOther?.();
  const other = await page.context().newPage();
  other.setDefaultTimeout(6000);
  await other.setViewportSize({width:1440,height:960});
  await other.route("**/*", route => route.request().url() === page.url()
    ? route.fulfill({ path: resolve("dist/index.html"), contentType:"text/html" }) : route.abort());
  await other.goto(page.url());
  await button(other,"Salvo neste navegador").waitFor();
  return {other, score};
}

async function rename(page:Page,title:string) {
  await button(page,/^Renomear partitura/).click();
  await page.locator("dialog input[name=value]").fill(title);
  await button(page,"Confirmar").click();
}

async function preventSwitch(page:Page) {
  await button(page,"Nova partitura").click();
  await button(page,"Criar partitura").click();
  const form = dialog(page,"Nova partitura");
  expect(await form.isVisible()).toBe(true);
  expect(await form.getByRole("alert").textContent()).toContain("Salve");
  await button(page,"Cancelar").click();
}

test("SM-24 consultar uma obra em outra aba não altera a data de edição nem gera uma cópia",()=>scene(async page=>{
  const {other,score}=await tabs(page);
  const original=()=>page.evaluate(id=>localStorage.getItem("solano:obra:"+id),score.score.id);
  const before=await original();
  await button(other,"Nova partitura").click();
  await button(other,"Criar partitura").click();
  await dialog(other,"Nova partitura").waitFor({state:"hidden"});
  expect((await current(other)).score.id).not.toBe(score.score.id);
  await button(other,"Minhas partituras, SolanoMusic").click();
  await other.locator(".score-link").filter({hasText:"Ensaio"}).click();
  await dialog(other,"Minhas partituras").waitFor({state:"hidden"});
  expect((await original())===before,"Ler a partitura não deve regravá-la").toBe(true);
  await reloadStored(other,score.score.id);
  await button(other,"Minhas partituras, SolanoMusic").click();
  const resume=other.locator(".score-link").filter({hasText:"Continuar"});
  await resume.waitFor();
  expect(await resume.textContent()).toContain("Ensaio");
  await other.keyboard.press("Escape");
  expect(await button(page,"Salvo neste navegador").isVisible()).toBe(true);
  await rename(page,"Edição única");
  expect((await current(page)).score.id).toBe(score.score.id);
  await button(other,"Salvar agora").waitFor();
  await other.close();
}),35000);

test.each([360,1440])("SM-57 a exclusão recusada revela o aviso e atualiza a ficha em %i px",width=>scene(async page=>{
  const {other,score}=await tabs(page);
  await button(page,"Nova partitura").click();
  await button(page,"Criar partitura").click();
  await dialog(page,"Nova partitura").waitFor({state:"hidden"});
  await page.setViewportSize({width,height:width===360?800:960});
  await button(page,"Minhas partituras, SolanoMusic").click();
  const item=page.locator("article").filter({hasText:"Ensaio"});
  await item.getByRole("button",{name:"Ações da partitura"}).click();
  await button(page,"Mover Ensaio para a lixeira").click();
  await rename(other,"Estudo revisado");
  const confirm=button(page,"Confirmar envio à lixeira");
  await confirm.press("Enter");
  const warning=dialog(page,"Minhas partituras").getByRole("alert").filter({hasText:/mudou em outra/});
  await warning.waitFor();
  expect(await warning.evaluate(el=>{
    const box=el.getBoundingClientRect();
    return document.activeElement===el && [box.top+1,box.bottom-1].every(y=>
      el.contains(document.elementFromPoint(box.left+box.width/2,y)));
  }),"O aviso deve receber foco e ficar inteiro à vista").toBe(true);
  expect(await confirm.count()).toBe(0);
  expect(await item.count()).toBe(0);
  expect(await page.locator(".score-link").filter({hasText:"Estudo revisado"}).count()).toBe(1);
  expect(await page.evaluate(id=>JSON.parse(localStorage.getItem("solano:ficha:"+id)??"{}").trash??null,
    score.score.id)).toBeNull();
  await other.close();
}),35000);

test("SM-26 uma cópia pendente não pode sumir ao criar outra obra",()=>scene(async page=>{
  const {other,score} = await tabs(page);
  await rename(other,"Versão B");
  await button(page,"Salvar agora").waitFor();
  await preventSwitch(page);
  await page.keyboard.press("Control+s");
  const copy = await current(page);
  expect(copy.score.id).not.toBe(score.score.id);
  expect(copy.score.title).toBe("Ensaio (cópia)");
  expect(copy.score.parts).toEqual(score.score.parts);
  await reloadStored(page,copy.score.id);
  await button(page,"Nova partitura").click();
  await button(page,"Criar partitura").click();
  await dialog(page,"Nova partitura").waitFor({state:"hidden"});
  expect((await current(page)).score.id).not.toBe(copy.score.id);
  for (const [id,title] of [[score.score.id,"Versão B"],[copy.score.id,"Ensaio (cópia)"]] as const) {
    expect(await page.evaluate(id=>JSON.parse(localStorage.getItem("solano:obra:"+id)!).project.score.title,id)).toBe(title);
  }
  await other.close();
}),35000);

test("SM-26 favoritar mantém o vínculo, lixeira separa a edição e preserva o original",()=>scene(async page=>{
  const {other,score} = await tabs(page);
  await button(other,"Minhas partituras, SolanoMusic").click();
  await button(other,"Adicionar aos favoritos").click();
  await button(other,"Remover dos favoritos").waitFor();
  await button(other,"Ações da partitura").click();
  await button(other,"Mover Ensaio para a lixeira").click();
  expect(await button(page,"Salvo neste navegador").isVisible()).toBe(true);
  await button(other,"Confirmar envio à lixeira").click();
  await button(page,"Salvar agora").waitFor();
  await preventSwitch(page);
  await rename(page,"Edição A");
  const copy=await current(page);
  expect(copy.score.id).not.toBe(score.score.id);
  expect(copy.score.title).toBe("Edição A");
  await reloadStored(page,copy.score.id);
  await button(page,"Minhas partituras, SolanoMusic").click();
  await button(page,"Lixeira").click();
  await button(page,"Restaurar Ensaio").click();
  await page.locator("dialog article").filter({hasText:"Ensaio"}).waitFor();
  expect(await page.locator("dialog article").count()).toBe(2);
  await other.close();
}),35000);

test("SM-26 o sufixo cabe no arquivo mesmo na fronteira de um símbolo musical",()=>scene(async page=>{
  const start="A".repeat(1015);
  const {other}=await tabs(page,start+"𝄞"+"b".repeat(7));
  await rename(other,"Versão B");
  await button(page,"Salvar agora").waitFor();
  await page.keyboard.press("Control+s");
  const copy=await current(page);
  expect(copy.score.title).toBe(start+" (cópia)");
  await reloadStored(page,copy.score.id);
  expect(await page.locator(".filename").textContent()).toBe(copy.score.title);
  await other.close();
}),35000);

test("SM-26 salvar a edição em tela pequena atualiza a biblioteca sem substituir a outra aba",()=>scene(async page=>{
  const {other,score}=await tabs(page);
  await page.setViewportSize({width:360,height:800});
  await rename(other,"Versão B");
  await page.getByText(/Esta edição virou uma cópia/).waitFor();
  await mkdir("build/qa",{recursive:true});
  for (const width of [360,1440]) {
    await page.setViewportSize({width,height:width===360?800:960});
    await button(page,"Minhas partituras, SolanoMusic").click();
    const action=button(page,"Salvar edição pendente");
    await action.waitFor();
    expect(await action.evaluate(el=>el.getBoundingClientRect().right<=innerWidth)).toBe(true);
    await page.evaluate(()=>document.fonts.ready.then(()=>true));
    await page.screenshot({path:"build/qa/conflito-"+width+".png",scale:"css",animations:"disabled"});
    if(width===360) await page.keyboard.press("Escape");
  }
  await page.setViewportSize({width:360,height:800});
  await button(page,"Salvar edição pendente").tap();
  await page.locator("dialog article").filter({hasText:"Ensaio (cópia)"}).waitFor();
  expect(await page.locator("dialog article").count()).toBe(2);
  const copy=await current(page);
  expect(copy.score.id).not.toBe(score.score.id);
  await reloadStored(page,copy.score.id);
  await other.close();
},true),35000);

test("SM-26 uma importação nativa aguarda o salvamento e continua com o mesmo arquivo",()=>scene(async page=>{
  const {other}=await tabs(page);
  await rename(other,"Revisão B");
  await button(page,"Salvar agora").waitFor();
  const next = createScore("Leitura de hoje","flute",2);
  await page.locator("input[type=file]").setInputFiles({
    name:"ensaio.solano", mimeType:"application/octet-stream", buffer:Buffer.from(await writeProject(next)),
  });
  await page.getByText("Salve a edição pendente antes de abrir o arquivo.",{exact:true}).waitFor();
  await button(page,"Salvar edição pendente").click();
  await page.locator("dialog").waitFor({state:"hidden"});
  expect((await current(page)).score.title).toBe("Leitura de hoje");
  const titles=await page.evaluate(()=>Object.entries(localStorage)
    .filter(([key])=>key.startsWith("solano:obra:")).map(([,value])=>JSON.parse(value).project.score.title).sort());
  expect(titles).toEqual(["Ensaio (cópia)","Leitura de hoje","Revisão B"]);
  await other.close();
}),35000);

test("SM-26 uma falha de cota mantém a edição na tela e permite baixar o arquivo editável",()=>scene(async page=>{
  const {other,score}=await tabs(page);
  await page.evaluate(()=>{
    const set=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value) {
      if (key.startsWith("solano:obra:")) throw new DOMException("Sem espaço","QuotaExceededError");
      set.call(this,key,value);
    };
  });
  await rename(page,"Ensaio sem espaço");
  await preventSwitch(page);
  await button(page,"Minhas partituras, SolanoMusic").click();
  await button(page,"Salvar edição pendente").click();
  await page.getByText(/Não foi possível salvar\. Libere espaço/).waitFor();
  const [download]=await Promise.all([page.waitForEvent("download"),button(page,"Baixar edição em memória").click()]);
  const file=await readProject(await readFile(await download.path()));
  if(file.status!=="ok") throw Error("Arquivo ilegível");
  expect(file.project.score.title).toBe("Ensaio sem espaço");
  expect(file.project.score.parts).toEqual(score.score.parts);
  expect((await current(page)).score.title).toBe("Ensaio");
  await other.close();
}),35000);

// O evento chega diretamente a window. No Chromium, um listener registrado
// após a montagem pode rodar depois do editor mesmo com captura habilitada.
async function holdNotice(page: Page) {
  await page.addInitScript(()=>{
    window.addEventListener("storage",event=>{
      if (!event.key?.startsWith("solano:obra:")) return;
      event.stopImmediatePropagation();
      Object.assign(window,{heldScoreKey:event.key});
    },true);
  });
}

async function checkNotice(page: Page,id: string,title: string) {
  await page.waitForFunction(key=>Reflect.get(window,"heldScoreKey")===key,"solano:obra:"+id);
  expect(await page.locator(".filename").textContent()).toBe(title);
}

test("SM-26 a gravação confere a revisão mesmo sem receber o evento da outra aba",()=>scene(async page=>{
  await holdNotice(page);
  const {other,score}=await tabs(page);
  await rename(other,"Versão B");
  await checkNotice(page,score.score.id,"Ensaio");
  const original=await current(other);
  expect(original.score.title).toBe("Versão B");
  await rename(page,"Versão A");
  const copy=await current(page);
  expect(copy.score.id).not.toBe(score.score.id);
  expect(copy.score.title).toBe("Versão A (cópia)");
  expect(copy.score.parts).toEqual(score.score.parts);
  expect(await page.locator(".filename").textContent()).toBe(copy.score.title);
  await rename(page,"Nova versão A");
  expect((await current(page)).score.id).toBe(copy.score.id);
  await page.keyboard.press("Control+z");
  expect(await current(page)).toEqual(copy);
  await reloadStored(page,copy.score.id);
  expect(await page.evaluate(id=>JSON.parse(localStorage.getItem("solano:obra:"+id)!).project,
    score.score.id)).toEqual(original);
  await other.close();
}),35000);

test("SM-26 uma alteração não notificada durante a consulta à biblioteca impede a exclusão",()=>scene(async page=>{
  await holdNotice(page);
  const {other,score}=await tabs(page);
  await button(page,"Minhas partituras, SolanoMusic").click();
  await button(page,"Ações da partitura").click();
  await button(page,"Mover Ensaio para a lixeira").click();
  await rename(other,"Versão B");
  await checkNotice(page,score.score.id,"Ensaio");
  await button(page,"Confirmar envio à lixeira").click();
  await button(page,"Salvar edição pendente").waitFor();
  expect((await current(page)).score.title).toBe("Versão B");
  expect(await page.evaluate(id=>JSON.parse(localStorage.getItem("solano:ficha:"+id)??"{}").trash??null,
    score.score.id)).toBeNull();
  await button(page,"Salvar edição pendente").click();
  expect((await current(page)).score.title).toBe("Ensaio (cópia)");
  await other.close();
}),35000);

test.each([true,false])("SM-26 desfazer e refazer na cópia preservam o histórico anterior ao conflito (aviso retido %s)",delayed=>scene(async page=>{
  if (delayed) await holdNotice(page);
  const {other,score}=await tabs(page,"Ensaio",()=>rename(page,"Primeira edição"));
  await rename(other,"Segunda edição");
  const external=await current(other);
  expect(external.score.title).toBe("Segunda edição");
  if (delayed) await checkNotice(page,score.score.id,"Primeira edição");
  else await button(page,"Salvar agora").waitFor();
  // A primeira ação após a mudança na outra aba já é um desfazer.
  await page.keyboard.press("Control+z");
  const undone=await current(page);
  expect(undone.score.id).not.toBe(score.score.id);
  expect(undone.score.title).toBe("Ensaio (cópia)");
  expect(await button(page,"Refazer").isEnabled()).toBe(true);
  await page.keyboard.press("Control+y");
  const redone=await current(page);
  expect(redone.score.id).toBe(undone.score.id);
  expect(redone.score.title).toBe("Primeira edição (cópia)");
  await page.keyboard.press("Control+z");
  expect(await current(page)).toEqual(undone);
  expect(await page.evaluate(id=>JSON.parse(localStorage.getItem("solano:obra:"+id)!).project,
    score.score.id)).toEqual(external);
  await other.close();
}),35000);
