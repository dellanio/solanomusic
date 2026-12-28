import { mkdir } from "node:fs/promises";
import type { Page } from "playwright-core";
import { expect, test } from "vitest";
import { type Project } from "../../src/core/archive";
import { setHit } from "../../src/core/instruments/kit";
import { createScore, writeAt } from "../../src/web/music";
import { button, check, current, dialog, scene } from "./accessible";

async function open(page: Page, project: Project) {
  await page.addInitScript(p=>{
    const key="solano:obra:"+p.score.id;
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key,JSON.stringify({project:p,updated:Date.now()}));
    localStorage.setItem("solano:atual",p.score.id);
  },project);
  await page.reload();
  await page.locator(".staff svg").first().waitFor();
  const before=await current(page);
  expect(before.score.id).toBe(project.score.id);
  await button(page,"Mapa de percussão").click();
  const panel=dialog(page,"Mapa de percussão");
  await panel.waitFor();
  const field=(key:string)=>panel.locator('[name="'+key+'"]');
  expect(await field("hitAction").count(),"É preciso poder editar um mapa pessoal").toBe(1);
  return {before,panel,field};
}

async function saved(page:Page,p:Project,revision:number) {
  await page.waitForFunction(({id,revision})=>{
    const raw=localStorage.getItem("solano:obra:"+id);
    return raw && localStorage.getItem("solano:atual")===id && JSON.parse(raw).project.score.revision===revision;
  },{id:p.score.id,revision});
  return current(page);
}

test("SM-38 · legenda, pré-escuta e edição isolada da bateria em 360 px",()=>scene(async page=>{
  const p=createScore("Duas baterias",["kit","kit"],1);
  for (const part of p.score.parts) {
    const v=part.measures[0]!.voices[0]!;
    writeAt(v,[0,1],[1,4],46);
    const event=v.events[0]!;
    if (event.kind!=="note") throw new Error("A amostra precisa de um golpe.");
    setHit(p.instruments[0]!,event,"open");
  }
  const {before,panel,field}=await open(page,p);
  const legend=panel.locator("[data-kit-legend]");
  expect(await legend.locator("[data-hit-id]").count()).toBe(p.instruments[0]!.kit!.length);
  await field("hit").selectOption("open");
  await button(page,"Pré-escutar golpe").click();
  expect(await current(page)).toEqual(before);
  await field("hitAction").selectOption("edit");
  await field("hitName").fill("Chimbal de ensaio");
  await field("hitHead").selectOption("SQ");
  await field("hitMidi").fill("54");
  await field("hitInput").fill("42");
  expect(await panel.innerText()).toMatch(/entrada.*diferente|entrada.*usada/i);
  await field("hitInput").fill("59");
  await field("hitVoice").selectOption("3");
  await field("hitStem").selectOption("down");
  await button(page,"Pré-escutar golpe").click();
  expect(await current(page)).toEqual(before);
  expect(await field("applyLinked").isChecked()).toBe(false);
  await button(page,"Confirmar").click();
  expect(await panel.isVisible()).toBe(true);
  await field("applyLinked").check();
  await field("hitMidi").fill("55");
  expect(await field("applyLinked").isChecked()).toBe(false);
  await field("applyLinked").check();
  await check(page,"mapa-percussao");
  await mkdir("build/qa",{recursive:true});
  await panel.evaluate(d=>d.scrollTop=0);
  expect(await panel.evaluate(d=>d.scrollWidth<=d.clientWidth+1)).toBe(true);
  await page.screenshot({path:"build/qa/percussao-360.png",scale:"css"});
  await button(page,"Confirmar").click();
  await panel.waitFor({state:"hidden"});
  const after=await saved(page,before,1);
  expect(after.score.parts[1]).toEqual(before.score.parts[1]);
  expect(after.instruments.find(i=>i.id==="kit")).toEqual(before.instruments[0]);
  const part=after.score.parts[0]!;
  expect(part.instrumentId).not.toBe("kit");
  expect(after.instruments.find(i=>i.id===part.instrumentId)?.kit).toContainEqual({
    id:"open",name:"Chimbal de ensaio",line:5,head:"SQ",input:59,midi:55,voice:3,stem:"down",
  });
  const event=part.measures[0]!.voices[0]!.events[0]!;
  expect(event).toEqual({...before.score.parts[0]!.measures[0]!.voices[0]!.events[0],head:"SQ",midi:55});
  await page.reload();
  await page.locator('.staff [data-event-id="'+event.id+'"]').first().waitFor({state:"attached"});
  await button(page,"Mapa de percussão").click();
  expect(await legend.innerText()).toContain("Chimbal de ensaio");
  expect(await current(page)).toEqual(after);
},true),40000);

test("M09 · cria a primeira técnica de uma linha sem escrever e depois insere pela caixa legada",()=>scene(async page=>{
  const p=createScore("Uma linha","kit",1);
  const part=p.score.parts[0]!;
  p.instruments=[{id:"kit",name:"Peça da turma",percussion:true,clef:"percussion",
    writtenOffset:0,lines:1,sound:"synth"}];
  part.measures[0]!.voices=part.measures[0]!.voices.slice(0,1);
  const {before,panel,field}=await open(page,p);
  expect(await field("hitAction").inputValue()).toBe("add");
  await field("hitName").fill("Borda curta");
  await field("hitLine").fill("1");
  await field("hitHead").selectOption("X");
  await field("hitInput").fill("0");
  await field("hitMidi").fill("44");
  await field("hitVoice").selectOption("2");
  await field("hitStem").selectOption("down");
  await button(page,"Pré-escutar golpe").click();
  expect(await current(page)).toEqual(before);
  await button(page,"Confirmar").click();
  await panel.waitFor({state:"hidden"});
  const savedMap=await saved(page,before,1);
  expect(savedMap.score.parts[0]!.measures[0]!.voices.every(v=>v.events.every(e=>e.kind==="rest"))).toBe(true);
  const item=savedMap.instruments[0]!.kit![0]!;
  expect(item).toMatchObject({name:"Borda curta",line:1,midi:44,input:0,head:"X",voice:2,stem:"down"});
  await button(page,"Mapa de percussão").click();
  expect(await field("hitAction").inputValue()).toBe("insert");
  expect(await field("hit").inputValue()).toBe(item.id);
  await button(page,"Confirmar").click();
  await panel.waitFor({state:"hidden"});
  const next=await saved(page,before,2);
  const voices=next.score.parts[0]!.measures[0]!.voices;
  expect(voices[0]).toEqual(before.score.parts[0]!.measures[0]!.voices[0]);
  expect(voices[1]!.events[0]).toMatchObject({kind:"note",head:"X",midi:44,hit:item.id,stem:"down"});
  expect(voices.flatMap(v=>v.events.filter(e=>e.kind==="note"))).toHaveLength(1);
  await page.keyboard.press("Control+z");
  expect(await saved(page,before,1)).toEqual(savedMap);
}),35000);
