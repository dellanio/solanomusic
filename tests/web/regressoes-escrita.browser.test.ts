import { readFile } from "node:fs/promises";
import type { Page } from "playwright-core";
import { expect, test } from "vitest";
import type { Project } from "../../src/core/archive";
import { createScore, writeAt } from "../../src/web/music";
import { makeTriplet } from "../../src/core/region";
import { sum } from "../../src/core/time";
import { messages } from "../core/play/sample";
import { button, current, dialog, scene } from "./accessible";
import { openStored, reloadStored } from "./stored-project";

async function open(page:Page,project:Project) {
  await page.setViewportSize({width:1440,height:960});
  await openStored(page,project);
  await painted(page);
}

async function painted(page:Page) {
  await page.locator(".staff svg").first().waitFor();
  await page.evaluate(async()=>{
    await document.fonts.ready;
    await new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
  });
}

async function saved(page:Page,p:Project,revision:number) {
  await page.waitForFunction(({id,revision})=>{
    const raw=localStorage.getItem("solano:obra:"+id);
    return raw && JSON.parse(raw).project.score.revision===revision;
  },{id:p.score.id,revision});
  return current(page);
}

async function reopen(page:Page,p:Project) {
  await reloadStored(page,p.score.id);
  await painted(page);
  expect(await current(page)).toEqual(p);
}

function head(page:Page,id:string) {
  return page.locator('.staff [data-event-id="'+id+'"]').first();
}

async function command(page:Page,name:string) {
  await page.locator(".staff").first().focus();
  await page.keyboard.press("Control+k");
  const palette=page.locator('[data-palette="primary"]');
  await palette.locator("input").first().fill(name);
  await palette.getByRole("button",{name,exact:true}).first().click();
}

async function midi(page:Page) {
  await button(page,"Exportar").first().click();
  const panel=dialog(page,"Exportar");
  const [file]=await Promise.all([
    page.waitForEvent("download"),
    panel.getByRole("button",{name:"Baixar MIDI",exact:true}).click(),
  ]);
  const bytes=await readFile(await file.path());
  expect(bytes.subarray(0,4).toString()).toBe("MThd");
  if (await panel.isVisible()) await page.keyboard.press("Escape");
  await panel.waitFor({state:"hidden"});
  const quarter=bytes.readUInt16BE(12);
  const tracks=messages(bytes);
  const notes=tracks.slice(1).map(track=>track.filter(e=>(e.status>>4)===9 && e.data[1]!>0)
    .map(e=>({midi:e.data[0]!,beat:e.tick/quarter,channel:e.status&15})));
  return {notes,tracks};
}

test("M01 · escrever a semínima no tempo três e voltar ao compasso vazio em um único passo",()=>scene(async page=>{
  const p=createScore("Terceiro tempo","flute",1);
  await open(page,p);
  const point=await page.locator("[data-measure-id]").first().evaluate(el=>{
    const box=el.getBoundingClientRect();
    return {x:box.left+box.width*0.57,y:box.top+box.height*0.56};
  });
  await page.mouse.click(point.x,point.y);
  const result=await saved(page,p,1);
  const voices=result.score.parts[0]!.measures[0]!.voices;
  expect(voices[0]!.events.map(e=>[e.kind,e.start,e.duration])).toEqual([
    ["rest",[0,1],[1,2]],["note",[1,2],[1,4]],["rest",[3,4],[1,4]],
  ]);
  expect(voices.slice(1)).toEqual(p.score.parts[0]!.measures[0]!.voices.slice(1));
  await button(page,"Desfazer").first().click();
  expect(await saved(page,p,0)).toEqual(p);
  await reopen(page,p);
}),35000);

test("M02 · a anacruse de 1/16 conserva o 4/4 e a posição dos ataques no compasso seguinte",()=>scene(async page=>{
  const p=createScore("Entrada breve","flute",2);
  const bars=p.score.parts[0]!.measures;
  for (const bar of bars) writeAt(bar.voices[0]!,[0,1],[1,4],72);
  await open(page,p);
  await command(page,"Anacruse");
  const form=dialog(page,"Anacruse");
  await form.locator('select[name="value"]').selectOption("16");
  await button(page,"Confirmar").click();
  await form.waitFor({state:"hidden"});
  const result=await saved(page,p,1);
  const [pickup,...later]=result.score.parts[0]!.measures;
  expect(pickup).toMatchObject({pickup:[1,16],meter:[4,4]});
  for (const v of pickup!.voices) expect(sum(v.events.map(e=>e.duration))).toEqual([1,16]);
  expect(later).toEqual(bars);
  await reopen(page,result);
  // A fórmula 4/4 é desenhada com dois glifos timeSig4 da fonte SMuFL.
  const ink=await page.locator(".staff svg").first().textContent();
  expect(ink?.split("\uE084").length).toBeGreaterThanOrEqual(3);
  const {notes,tracks}=await midi(page);
  expect(notes[0]!.map(n=>n.beat)).toEqual([0.25,4.25]);
  expect(tracks[0]!.filter(e=>e.type===0x58).map(e=>e.data.slice(0,2))).toEqual([[4,2]]);
}),35000);

test("M03 · Delete na voz dois apaga, oculta e reexibe uma única pausa sem deslocar a primeira voz",()=>scene(async page=>{
  const p=createScore("Duas vozes","flute",1);
  const [one,two]=p.score.parts[0]!.measures[0]!.voices;
  writeAt(one!,[0,1],[1,1],60);
  const id=writeAt(two!,[1,2],[1,4],76);
  await open(page,p);
  await head(page,id).click();
  expect(await page.locator(".position").textContent()).toContain("Voz 2");
  let last=p;
  for (const [i,hidden] of [false,true,false].entries()) {
    await page.keyboard.press("Delete");
    last=await saved(page,p,i+1);
    const voices=last.score.parts[0]!.measures[0]!.voices;
    expect(voices[0]).toEqual(one);
    const events=voices[1]!.events;
    expect(events.map(e=>e.id)).toEqual(two!.events.map(e=>e.id));
    expect(events.filter(e=>e.id===id)).toEqual([{kind:"rest",id,hidden,start:[1,2],duration:[1,4]}]);
    expect(sum(events.map(e=>e.duration))).toEqual([1,1]);
  }
  await reopen(page,last);
  expect((await midi(page)).notes[0]!.map(n=>n.midi)).toEqual([60]);
}),35000);

test("M04 · atravessar a barra com prolongamento produz um ataque MIDI, expressão produz dois",()=>scene(async page=>{
  const p=createScore("Sustentação","flute",2);
  const [first,last]=p.score.parts[0]!.measures;
  const id=writeAt(first!.voices[0]!,[3,4],[1,4],67);
  writeAt(last!.voices[0]!,[0,1],[1,4],67);
  await open(page,p);
  let prior=p;
  for (const [i,kind] of (["tie","slur"] as const).entries()) {
    await head(page,id).click();
    await command(page,kind==="tie"?"Ligadura de prolongamento":"Ligadura de expressão");
    const next=await saved(page,prior,i+1);
    const note=next.score.parts[0]!.measures[0]!.voices[0]!.events.find(e=>e.id===id)!;
    expect(note.marks).toEqual([kind]);
    expect(next.score.parts[0]!.measures[1]).toEqual(last);
    await reopen(page,next);
    expect((await midi(page)).notes[0]!.map(n=>[n.beat,n.midi]))
      .toEqual(kind==="tie"?[[3,67]]:[[3,67],[4,67]]);
    prior=next;
  }
}),45000);

test("M05 · a tercina no tempo dois atravessa as partes em som real, o recorte parcial exige decisão",()=>scene(async page=>{
  const p=createScore("Recorte do pulso",["flute","clarinet"],2);
  const id=writeAt(p.score.parts[0]!.measures[0]!.voices[0]!,[1,4],[1,4],62);
  const target=p.score.parts[1]!.measures[0]!.voices[0]!;
  writeAt(target,[0,1],[1,4],60);
  writeAt(target,[3,4],[1,4],60);
  p.score=makeTriplet(p.score,id);
  const [source,dest]=p.score.parts;
  await open(page,p);
  await button(page,"Página").first().click();
  await dialog(page,"Página e exercícios").getByRole("button",{name:"Região",exact:true}).click();
  const panel=dialog(page,"Editar região");
  const field=(name:string)=>panel.getByLabel(name,{exact:true});
  await field("Início no compasso").fill("1/4");
  await field("Fim no compasso").fill("5/12");
  await field("Pauta de destino").selectOption(dest!.id);
  await field("Compasso de destino").fill("1");
  await field("Entrada no destino").fill("1/4");
  expect(await field("Alturas ao colar").inputValue()).toBe("sound");
  const apply=button(page,"Aplicar à região");
  await button(page,"Ver prévia").click();
  await panel.getByRole("alert").filter({hasText:/quiáltera/i}).waitFor();
  expect(await apply.count()).toBe(0);
  const detach=panel.locator("input[name=detach]");
  await detach.check();
  await button(page,"Ver prévia").click();
  const preview=panel.getByRole("region",{name:"Prévia da região"});
  expect(await preview.innerText()).toMatch(/agrupamento incompleto/i);
  expect(await apply.isDisabled()).toBe(true);
  expect(await current(page)).toEqual(p);
  await detach.uncheck();
  await field("Fim no compasso").fill("1/2");
  await button(page,"Ver prévia").click();
  expect(await preview.innerText()).toContain("Duração 1/4");
  expect(await current(page)).toEqual(p);
  await apply.click();
  await panel.waitFor({state:"hidden"});
  const result=await saved(page,p,1);
  expect(result.score.parts[0]).toEqual(source);
  const copy=result.score.parts[1]!;
  expect(copy.measures[1]).toEqual(dest!.measures[1]);
  expect(copy.measures[0]!.voices.slice(1)).toEqual(dest!.measures[0]!.voices.slice(1));
  const voice=copy.measures[0]!.voices[0]!;
  const group=voice.events.filter(e=>e.tuplet);
  expect(group.map(e=>[e.start,e.duration,e.kind==="note"&&e.midi])).toEqual([
    [[1,4],[1,12],62],[[1,3],[1,12],62],[[5,12],[1,12],62],
  ]);
  expect(new Set(group.map(e=>e.tuplet)).size).toBe(1);
  expect(group[0]!.tuplet).not.toBe(source!.measures[0]!.voices[0]!.events[1]!.tuplet);
  expect(voice.events.filter(e=>e.kind==="note"&&!e.tuplet)).toEqual(target.events.filter(e=>e.kind==="note"));
  expect(sum(voice.events.map(e=>e.duration))).toEqual([1,1]);
  await reopen(page,result);
  expect((await midi(page)).notes.map(track=>track.map(n=>n.midi))).toEqual([[62,62,62],[60,62,62,62,60]]);
}),45000);

test("M06 · editar a parte, mover sua quebra e restaurar o layout conserva a correção na grade",()=>scene(async page=>{
  const p=createScore("Quebra da parte",["flute","clarinet"],4);
  const part=p.score.parts[1]!;
  const id=writeAt(part.measures[0]!.voices[0]!,[0,1],[1,4],60);
  p.layouts.overrides=[{partId:part.id,pageBreaks:[part.measures[1]!.id]}];
  await open(page,p);
  const view=page.getByLabel("Vista da partitura");
  const papers=page.locator("article.paper");
  const start=()=>papers.nth(1).locator(".system").first().getAttribute("data-bar");
  expect(await papers.count()).toBe(1);
  await view.selectOption(part.id);
  expect(await start()).toBe("2");
  await head(page,id).click();
  await page.keyboard.press("ArrowUp");
  const corrected=await saved(page,p,1);
  expect(corrected.score.parts[1]!.measures[0]!.voices[0]!.events[0]).toMatchObject({id,midi:61});
  await button(page,"Página").first().click();
  await page.locator("input[name=pages]").fill("3");
  await button(page,"Aplicar diagramação").click();
  const moved=await saved(page,p,2);
  expect(await start()).toBe("3");
  expect(moved.score.parts).toEqual(corrected.score.parts);
  expect(moved.layouts.overrides).toMatchObject([{partId:part.id,pageBreaks:[part.measures[2]!.id]}]);
  await view.selectOption("");
  expect(await papers.count()).toBe(1);
  await head(page,id).waitFor();
  await view.selectOption(part.id);
  await button(page,"Página").first().click();
  await button(page,"Restaurar layout").click();
  const restored=await saved(page,p,3);
  expect(restored.layouts.overrides?.some(item=>item.partId===part.id)).toBeFalsy();
  expect(restored.score.parts).toEqual(corrected.score.parts);
  expect(await papers.count()).toBe(1);
  await reopen(page,restored);
  expect((await midi(page)).notes[1]!.map(n=>n.midi)).toEqual([61]);
}),40000);
