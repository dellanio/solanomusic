import { mkdir,readFile } from "node:fs/promises";
import { test, expect } from "vitest";
import { unzipSync } from "fflate";
import type { Page } from "playwright-core";
import { createScore, writeAt } from "../../src/web/music";
import { readProject } from "../../src/core/archive";
import { midiBytes } from "../../src/core/play/midi";
import { openStored } from "./stored-project";
import { button, check, current, dialog, scene } from "./accessible";

async function setup(page:Page,width:number) {
  await page.setViewportSize({width,height:width===360?800:960});
  const p=createScore("Dueto em aula",["flute","clarinet"],2);
  p.score.revision=18;
  for(const line of p.score.parts) writeAt(line.measures[0]!.voices[0]!,[0,1],[1,4],60);
  await openStored(page,p);
  await page.locator(".workspace .staff svg").first().waitFor();
  await button(page,"Exportar").first().click();
  const panel=dialog(page,"Exportar");
  const disclosure=panel.getByText("Conferir arquivo e tamanho",{exact:true});
  expect(await disclosure.count()).toBe(1);
  await disclosure.click();
  const choose=panel.getByLabel("Formato da conferência");
  const size=panel.locator("[data-file-bytes]");
  const calculate=button(page,"Preparar arquivo");
  const final=button(page,"Baixar cópia conferida");
  const scope=panel.getByLabel("Escopo da exportação");
  return {p,scope,panel,choose,size,calculate,final,disclosure};
}

for(const width of [360,1440]) test("SM-56 · conferir a parte e baixar só os bytes aprovados em "+width,()=>scene(async page=>{
  const {p,scope,panel,choose,size,calculate,final}=await setup(page,width);
  let downloads=0;
  page.on("download",()=>downloads++);
  const clarinet=p.score.parts[1]!;
  await choose.selectOption("midi");
  await calculate.click();
  await size.waitFor();
  expect(await size.innerText()).toContain("grade · r18.mid");
  await scope.selectOption(clarinet.id);
  expect(await final.count()).toBe(0);
  await calculate.click();
  await size.waitFor();
  expect(await size.innerText()).toContain("02 Clarinete");
  const expected=midiBytes(p,{parts:[clarinet.id]});
  expect(await size.getAttribute("data-file-bytes")).toEqual(String(expected.byteLength));
  expect(await size.innerText()).toContain(expected.byteLength+" bytes");
  expect(await current(page)).toEqual(p);
  expect(downloads).toBe(0);
  expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await size.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
  await check(page,"conferencia-arquivo-"+width);
  await mkdir("build/qa",{recursive:true});
  await page.screenshot({path:"build/qa/conferir-arquivo-"+width+".png",scale:"css"});
  // A cópia já está pronta. Gerar outro worker ou renomeá-la aqui é erro.
  await page.evaluate(()=>Object.defineProperty(window,"Worker",{value:class {
    constructor(){ throw new Error("Arquivo processado pela segunda vez"); }
  }}));
  const [file]=await Promise.all([page.waitForEvent("download"),final.click()]);
  expect(file.suggestedFilename()).toMatch(/02 Clarinete.+r18\.mid$/);
  expect(new Uint8Array(await readFile(await file.path()))).toEqual(expected);
  expect(downloads).toBe(1);
  await button(page,"Exportar").first().click();
  expect(await panel.getByRole("region",{name:"Última exportação"}).innerText()).toContain(file.suggestedFilename());
},width===360),30000);

test("SM-56 · medir PDF, pacote, intercâmbio e projeto sem envio e sem misturar as partes",()=>scene(async page=>{
  const {p,scope,panel,choose,size,calculate,final,disclosure}=await setup(page,1440);
  await scope.selectOption(p.score.parts[1]!.id);
  for (const [option,ext] of [["pdf","pdf"],["parts","zip"],["musicxml","musicxml"],["mxl","mxl"],["solano","solano"]] as const) {
    await choose.selectOption(option);
    expect(await size.count()).toBe(0);
    await calculate.click();
    await size.waitFor();
    expect(await size.innerText()).toContain("r18."+ext);
    expect(Number(await size.getAttribute("data-file-bytes"))).toBeGreaterThan(70);
  }
  expect(await size.innerText()).toContain("grade · r18.solano");
  await disclosure.click();
  expect(await final.count()).toBe(0);
  await disclosure.click();
  await choose.selectOption("solano");
  await calculate.click();
  await size.waitFor();
  const n=Number(await size.getAttribute("data-file-bytes"));
  const [file]=await Promise.all([page.waitForEvent("download"),final.click()]);
  const bytes=await readFile(await file.path());
  expect(bytes.length).toBe(n);
  expect(await readProject(new Uint8Array(bytes))).toEqual({status:"ok",project:p});
  await panel.waitFor({state:"hidden"});
  await button(page,"Exportar").first().click();
  await disclosure.click();
  await choose.selectOption("parts");
  await calculate.click();
  await size.waitFor();
  const [all]=await Promise.all([page.waitForEvent("download"),final.click()]);
  expect(Object.keys(unzipSync(await readFile(await all.path())))).toHaveLength(2);
}),45000);

test("SM-56 · o MP3 precisa de consentimento e mudar a contagem descarta a cópia anterior",()=>scene(async page=>{
  const {p,panel,choose,size,calculate,final}=await setup(page,1440);
  await choose.selectOption("mp3");
  expect(await calculate.isDisabled()).toBe(true);
  await panel.getByRole("checkbox",{name:/Aceitar timbres/}).check();
  await calculate.click();
  await size.waitFor();
  const old=Number(await size.getAttribute("data-file-bytes"));
  await panel.getByRole("checkbox",{name:"Contagem inicial no MP3"}).check();
  expect(await final.count()).toBe(0);
  await calculate.click();
  await size.waitFor();
  expect(Number(await size.getAttribute("data-file-bytes"))).toBeGreaterThan(old);
  expect(await current(page)).toEqual(p);
  await page.keyboard.press("Escape");
  await panel.waitFor({state:"hidden"});
  await button(page,"Exportar").first().click();
  expect(await panel.getByRole("region",{name:"Última exportação"}).count()).toBe(0);
}),35000);
