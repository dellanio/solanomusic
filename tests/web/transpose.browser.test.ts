import { mkdir } from "node:fs/promises";
import type { Page } from "playwright-core";
import { expect, test } from "vitest";
import { createScore, writeAt } from "../../src/web/music";
import { openStored } from "./stored-project";
import { button, check, current, dialog, scene } from "./accessible";

async function prepare(page:Page,id:"clarinet"|"guitar", {secondExercise=false,numbered=false}={}) {
  const project=createScore("Conferência de tom",[id,"flute","kit"],3);
  for (const [i,part] of project.score.parts.entries()) {
    for (const m of part.measures) {
      const voice=m.voices[0]!;
      writeAt(voice,[0,1],[1,1],i===2 ? 38 : !i && id==="guitar" ? 40 : 60);
      if (i===0) Object.assign(voice.events[0]!,{chord:"C/G",lyrics:["Vem‿o"]},
        id==="guitar" ? {tab:{string:6,fret:0}} : {});
    }
  }
  if (numbered) for (const part of project.score.parts) part.measures[1]!.startNumber=42;
  if (secondExercise) {
    const bars=project.score.parts[0]!.measures;
    bars[0]!.key="Gm";
    project.layouts.breaks.push(bars[1]!.id);
  }
  await openStored(page,project);
  const note=project.score.parts[0]!.measures[0]!.voices[0]!.events[0]!;
  await page.locator('.staff svg [data-event-id="'+note.id+'"]').first().waitFor({state:"attached"});
  const before=await current(page);
  expect(before.score.id).toBe(project.score.id);
  await page.keyboard.press("Control+k");
  const palette=page.locator('[data-palette="primary"]');
  await palette.locator("input").first().fill("Transpor");
  await palette.getByRole("button",{name:"Transpor",exact:true}).first().click();
  const panel=dialog(page,"Transpor");
  await panel.waitFor();
  const preview=panel.locator("[data-transpose-preview]");
  expect(await preview.count(),"A caixa precisa mostrar uma prévia antes de gravar").toBe(1);
  return {before,panel,preview,field:(name:string)=>panel.locator('[name="'+name+'"]')};
}

async function saved(page:Page,id:string,revision:number) {
  await page.waitForFunction(({id,revision})=>{
    const item=localStorage.getItem("solano:obra:"+id);
    return item && localStorage.getItem("solano:atual")===id && JSON.parse(item).project.score.revision===revision;
  },{id,revision});
  return current(page);
}

test("SM-05 · a prévia por tom mostra a direção e a cifra, limita a parte e permite um único desfazer",()=>scene(async page=>{
  const {before,panel,field,preview}=await prepare(page,"clarinet");
  expect(await field("value").inputValue()).toBe("2");
  expect(await preview.innerText()).toMatch(/percussão/i);
  await field("scope").selectOption("part");
  await field("start").fill("2");
  await field("end").fill("2");
  await field("mode").selectOption("key");
  await field("target").selectOption("Bb");
  await field("direction").selectOption("down");
  await field("spelling").selectOption("flat");
  const text=await preview.innerText();
  expect(text).toMatch(/[-−]2 semitons/);
  expect(text).toContain("60 → 58");
  expect(text).toContain("62 → 60");
  expect(text).toContain("C/G → Bb/F");
  expect(await current(page)).toEqual(before);
  await check(page,"transpor-tonalidade");
  await mkdir("build/qa",{recursive:true});
  await panel.evaluate(d=>d.scrollTop=0);
  expect(await panel.evaluate(d=>d.scrollWidth<=d.clientWidth+1)).toBe(true);
  await page.screenshot({path:"build/qa/transpor-360.png",scale:"css"});
  await button(page,"Confirmar").click();
  await panel.waitFor({state:"hidden"});
  const after=await saved(page,before.score.id,before.score.revision+1);
  expect(after.score.parts.slice(1)).toEqual(before.score.parts.slice(1));
  const ms=after.score.parts[0]!.measures;
  expect(ms.map(m=>m.key)).toEqual([undefined,"Bb","C"]);
  expect(ms[1]!.voices[0]!.events[0]).toMatchObject({midi:58,chord:"Bb/F",lyrics:["Vem‿o"]});
  await page.keyboard.press("Control+z");
  expect(await saved(page,before.score.id,before.score.revision)).toEqual(before);
},true),35000);

test("SM-05 · transpor o exercício seguinte usa a sua armadura inicial mesmo após um tom menor",()=>scene(async page=>{
  const {before,panel,field,preview}=await prepare(page,"clarinet",{secondExercise:true});
  await field("scope").selectOption("part");
  await field("start").fill("2");
  await field("end").fill("2");
  await field("mode").selectOption("key");
  expect(await panel.innerText()).toMatch(/Referência em som real · Dó maior/);
  await field("target").selectOption("Db");
  await field("direction").selectOption("up");
  await field("spelling").selectOption("flat");
  expect(await preview.innerText()).toMatch(/\+1 semitom/);
  expect(await preview.innerText()).toContain("C/G → Db/Ab");
  expect(await current(page)).toEqual(before);
  await button(page,"Confirmar").click();
  await panel.waitFor({state:"hidden"});
  const after=await saved(page,before.score.id,before.score.revision+1);
  const bars=after.score.parts[0]!.measures;
  expect(bars.map(m=>m.key)).toEqual(["Gm","Db","C"]);
  expect(bars[1]!.voices[0]!.events[0]).toMatchObject({ midi:61, accidental:"b", chord:"Db/Ab" });
  await page.keyboard.press("Control+z");
  expect(await saved(page,before.score.id,before.score.revision)).toEqual(before);
},true),35000);

test("SM-05 · a prévia e o diagnóstico de TAB distinguem número impresso e posição",()=>scene(async page=>{
  const {before,panel,field,preview}=await prepare(page,"guitar",{numbered:true});
  expect(await preview.innerText()).toContain("Compassos 1 a 43 (posição 3)");
  await field("start").fill("2");
  await field("end").fill("2");
  await field("value").fill("-1");
  const text=await preview.innerText();
  expect(text).toContain("Compasso 42 (posição 2)");
  expect(text).toMatch(/Sem posição em .*, compasso 42 \(posição 2\), MIDI 39/);
  expect(await panel.evaluate(d=>d.scrollWidth<=d.clientWidth+1)).toBe(true);
  expect(await current(page)).toEqual(before);
},true),35000);

test("SM-05 · o alerta de TAB exige uma decisão atual e respeita armaduras e cifras desmarcadas",()=>scene(async page=>{
  const {before,panel,field,preview}=await prepare(page,"guitar");
  await field("value").fill("-1");
  expect(await preview.innerText()).toMatch(/TAB/i);
  expect(await preview.innerText()).toMatch(/extensão/i);
  await field("keys").uncheck();
  await field("chords").uncheck();
  expect(await field("allowUnfingered").isChecked()).toBe(false);
  await button(page,"Confirmar").click();
  expect(await panel.isVisible()).toBe(true);
  expect(await current(page)).toEqual(before);
  await field("allowUnfingered").check();
  await field("value").fill("-2");
  expect(await field("allowUnfingered").isChecked()).toBe(false);
  await field("allowUnfingered").check();
  await button(page,"Confirmar").click();
  await panel.waitFor({state:"hidden"});
  const after=await saved(page,before.score.id,before.score.revision+1);
  const first=after.score.parts[0]!.measures[0]!;
  expect(first.key).toBeUndefined();
  expect(first.voices[0]!.events[0]).toMatchObject({midi:38,chord:"C/G",lyrics:["Vem‿o"]});
  expect(first.voices[0]!.events[0]).not.toHaveProperty("tab");
  expect(after.score.parts[2]).toEqual(before.score.parts[2]);
}),35000);
