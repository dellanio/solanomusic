import { mkdir } from "node:fs/promises";
import type { Page } from "playwright-core";
import { expect, test } from "vitest";
import { type Project } from "../../src/core/archive";
import { ensureVoice } from "../../src/core/voices";
import { setHit } from "../../src/core/instruments/kit";
import { createScore, writeAt } from "../../src/web/music";
import { button, check, current, dialog, scene } from "./accessible";
import { openStored, reloadStored } from "./stored-project";

async function open(page: Page, project: Project) {
  await openStored(page,project);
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
  await reloadStored(page,after.score.id);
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
  await reloadStored(page,before.score.id);
  await page.locator(".staff svg").first().waitFor();
  expect(await current(page)).toEqual(savedMap);
}),35000);

for (const width of [360,1440]) test("SM-38 · autorizar só o golpe indicado e desfazer sem afetar a voz 1 em "+width,()=>scene(async page=>{
  await page.setViewportSize({width,height:width===360?800:960});
  const p=createScore("Ensaio de bateria","kit",2);
  const part=p.score.parts[0]!;
  ensureVoice(p,part.id,2);
  const bar=part.measures[0]!;
  bar.startNumber=42;
  const v=bar.voices[1]!;
  writeAt(v,[0,1],[1,2],36);
  const original=v.events[0]!;
  if(original.kind!=="note") throw Error("Faltou o bumbo.");
  setHit(p.instruments[0]!,original,"kick");
  const {before,field,panel}=await open(page,p);
  await field("hit").selectOption("pedal");
  const authorize=panel.getByRole("checkbox",{name:/Substituir Bumbo por Chimbal de pedal/i});
  expect(await authorize.count()).toBe(1);
  expect(await panel.innerText()).toMatch(/compasso 42.*voz 2/i);
  await button(page,"Confirmar").click();
  expect(await panel.isVisible()).toBe(true);
  expect(await current(page)).toEqual(before);
  await authorize.check();
  await field("hit").selectOption("floor");
  expect(await authorize.count()).toBe(0);
  await field("hit").selectOption("pedal");
  expect(await authorize.isChecked()).toBe(false);
  await authorize.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
  expect(await panel.evaluate(d=>d.scrollWidth<=d.clientWidth+1)).toBe(true);
  await check(page,"golpe-ocupado-"+width);
  await mkdir("build/qa",{recursive:true});
  await page.screenshot({path:"build/qa/golpe-ocupado-"+width+".png",scale:"css"});
  await authorize.check();
  await button(page,"Confirmar").click();
  await panel.waitFor({state:"hidden"});
  const after=await saved(page,before,1);
  const voices=after.score.parts[0]!.measures[0]!.voices;
  expect(voices[0]).toEqual(bar.voices[0]);
  expect(voices[1]!.events[0]).toEqual({...original,midi:44,head:"X",hit:"pedal"});
  await page.keyboard.press("Control+z");
  expect(await saved(page,before,0)).toEqual(before);
  await button(page,"Mapa de percussão").click();
  await field("hitAction").selectOption("edit");
  expect(await field("hitVoice").locator("option").count()).toBe(9);
  await field("hitVoice").selectOption("8");
  await button(page,"Confirmar").click();
  await panel.waitFor({state:"hidden"});
  const mapped=await saved(page,before,1);
  expect(mapped.score.parts[0]!.measures[0]!.voices).toHaveLength(8);
  await reloadStored(page,mapped.score.id);
  await button(page,"Mapa de percussão").click();
  await field("hitAction").selectOption("edit");
  expect(await field("hitVoice").inputValue()).toBe("8");
},width===360),35000);

test("M09 · pré-escuta usa a curva curta da bateria e relata saída indisponível",()=>scene(async page=>{
  const p=createScore("Referência da bateria","kit",1);
  const {before,field,panel}=await open(page,p);
  await page.evaluate(()=>{
    const osc=OscillatorNode.prototype;
    const start=osc.start,stop=osc.stop;
    const param=AudioParam.prototype;
    const decay=param.exponentialRampToValueAtTime;
    const exit=new WeakMap<AudioParam,number>();
    const times=new WeakMap<OscillatorNode,number>();
    const records:number[][]=[];
    param.exponentialRampToValueAtTime=function(value,time) {
      exit.set(this,value);
      return decay.call(this,value,time);
    };
    osc.start=function(time=0) {
      times.set(this,time);
      return start.call(this,time);
    };
    osc.stop=function(time=0){
      const ms=Math.round((time-times.get(this)!)*1000);
      const end=exit.get(this.frequency);
      records.push([end===undefined ? -1 : Math.round(69+12*Math.log2(end/440)),ms]);
      document.body.dataset.hits=JSON.stringify(records);
      return stop.call(this,time);
    };
  });
  await field("hit").selectOption("closed");
  await button(page,"Pré-escutar golpe").click();
  await button(page,"Ouvir Chimbal aberto").click();
  expect(JSON.parse((await page.locator("body").getAttribute("data-hits"))!)).toEqual([[42,140],[46,140]]);
  expect(await current(page)).toEqual(before);
  await page.evaluate(()=>Object.defineProperty(window,"AudioContext",{value:class {
    constructor() { throw new DOMException("dispositivo de teste","NotAllowedError"); }
  }}));
  await button(page,"Pré-escutar golpe").click();
  expect(await panel.innerText()).toMatch(/Ativar áudio.*saída/i);
  expect(await panel.innerText()).not.toContain("dispositivo de teste");
  expect(await current(page)).toEqual(before);
}),25000);
