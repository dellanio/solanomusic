import { mkdir } from "node:fs/promises";
import type { Page } from "playwright-core";
import { expect, test } from "vitest";
import { writeProject } from "../../src/core/archive";
import { createScore, writeAt } from "../../src/web/music";
import { button, check, current, dialog, scene } from "./accessible";
import { openStored, reloadStored } from "./stored-project";

const local=[{id:"local-1",name:"Fila 1"},{id:"local-2",name:"Fila 2"}];
const external=[{id:"local-1",name:"Reserva A17"},{id:"outro-2",name:"Reserva B23"},{id:"outro-3",name:"Reserva Z41"}];

async function open(page:Page,withPlayers=true) {
  const target=createScore("Turma",["flute","clarinet"],1);
  if (withPlayers) target.score.players=structuredClone(local);
  const source=createScore("Trecho de origem",["flute","clarinet"],2);
  source.score.players=structuredClone(external);
  for (const [i,part] of source.score.parts.entries()) {
    const bar=part.measures[0]!;
    bar.players=[{playerId:external[i]!.id,from:[0,1],to:[1,1]}];
    writeAt(bar.voices[0]!,[0,1],[1,4],60);
  }
  source.score.parts[0]!.measures[1]!.players=[{playerId:external[2]!.id,from:[0,1],to:[1,1]}];
  await openStored(page,target);
  await page.locator(".staff svg").first().waitFor();
  await button(page,"Página").click();
  const panel=dialog(page,"Página e exercícios");
  await panel.getByText("Copiar compassos",{exact:true}).click();
  await panel.getByLabel("Outro projeto .solano",{exact:true}).setInputFiles({
    name:"trecho.solano",mimeType:"application/octet-stream",buffer:Buffer.from(await writeProject(source)),
  });
  await panel.getByText("Trecho de origem · r0",{exact:true}).waitFor();
  expect(await current(page)).toEqual(target);
  const apply=button(page,"Adicionar como exercício");
  expect(await apply.isDisabled(),"Vínculos externos exigem uma decisão antes da cópia").toBe(true);
  const choice=(n:number)=>panel.getByLabel("Destino da origem "+n,{exact:true});
  const simulate=button(page,"Simular cópia");
  const consent=panel.getByRole("checkbox",{name:/Confirmo a associação/});
  const review=panel.getByRole("region",{name:"Prévia da cópia"});
  async function preview() {
    await simulate.click();
    await review.waitFor();
    expect(await review.evaluate(el=>el===document.activeElement)).toBe(true);
    return review.innerText();
  }
  return {target,source,panel,choice,simulate,consent,review,apply,preview};
}

async function revision(page:Page,id:string,r:number) {
  await page.waitForFunction(({id,r})=>{
    const value=localStorage.getItem("solano:obra:"+id);
    return value && JSON.parse(value).project.score.revision===r;
  },{id,r});
  return current(page);
}

test("SM-36 · a associação explícita usa só músicos do trecho e salva a cópia local depois da confirmação",()=>scene(async page=>{
  const {target,source,panel,choice,simulate,consent,review,apply,preview}=await open(page);
  expect(await choice(1).inputValue(),"Nem um ID coincidente autoriza a escolha automática").toBe("");
  expect(await choice(3).count()).toBe(0);
  for (const player of external) expect(await panel.innerHTML()).not.toContain(player.name);
  await choice(1).selectOption(local[1]!.id);
  expect(await simulate.isDisabled()).toBe(true);
  await choice(2).selectOption(local[0]!.id);
  const report=await preview();
  expect(report).toContain("Fila 1");
  expect(report).toContain("Fila 2");
  expect(await apply.isDisabled()).toBe(true);
  await consent.check();
  await panel.getByLabel("Título da cópia").fill("Trecho local");
  expect(await review.count()).toBe(0);
  expect(await apply.isDisabled()).toBe(true);
  await preview();
  expect(await consent.isChecked()).toBe(false);
  await consent.check();
  expect(await current(page)).toEqual(target);
  await apply.click();
  const saved=await revision(page,target.score.id,1);
  expect(saved.score.players).toEqual(local);
  expect(saved.score.parts.map(part=>part.measures[1]!.players![0]!.playerId)).toEqual(["local-2","local-1"]);
  expect(saved.layouts.blocks![1]).toMatchObject({title:"Trecho local",origin:{scoreId:source.score.id,first:1,last:1}});
  for (const player of external) expect(JSON.stringify(saved)).not.toContain(player.name);
  expect(await page.evaluate(id=>localStorage.getItem("solano:obra:"+id),source.score.id)).toBeNull();
  await page.keyboard.press("Escape");
  await panel.waitFor({state:"hidden"});
  await page.locator(".staff").first().focus();
  await page.keyboard.press("Control+z");
  expect(await revision(page,target.score.id,0)).toEqual(target);
  await page.keyboard.press("Control+y");
  expect(await revision(page,target.score.id,1)).toEqual(saved);
  await reloadStored(page,target.score.id);
  await page.locator(".staff svg").first().waitFor();
  expect(await current(page)).toEqual(saved);
}),35000);

test("SM-36 · a simulação detecta a sobreposição e reavalia as associações ao ampliar o trecho",()=>scene(async page=>{
  const {target,panel,choice,consent,apply,preview,review}=await open(page);
  for (const n of [1,2]) await choice(n).selectOption(local[0]!.id);
  expect(await preview()).toMatch(/sobreposição.*compasso 2/i);
  expect(await consent.count()).toBe(0);
  expect(await apply.isDisabled()).toBe(true);
  expect(await panel.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await check(page,"musicos-copia-360");
  await mkdir("build/qa",{recursive:true});
  await page.screenshot({path:"build/qa/musicos-copia-360.png",scale:"css"});
  await panel.getByLabel("Até o compasso",{exact:true}).fill("2");
  expect(await review.count()).toBe(0);
  expect(await choice(3).inputValue()).toBe("");
  expect(await apply.isDisabled()).toBe(true);
  await button(page,"Usar esta folha").click();
  expect(await choice(1).count()).toBe(0);
  expect(await apply.isEnabled()).toBe(true);
  expect(await current(page)).toEqual(target);
},true),35000);

test("SM-36 · sem cadastro local a cópia vinculada explica como preparar a folha",()=>scene(async page=>{
  const {target,panel,apply}=await open(page,false);
  expect(await panel.innerText()).toMatch(/cadastre.*Músicos e trocas/i);
  expect(await apply.isDisabled()).toBe(true);
  expect(await current(page)).toEqual(target);
}),30000);
