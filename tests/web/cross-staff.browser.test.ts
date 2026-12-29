import { mkdir } from "node:fs/promises";
import type { Locator, Page } from "playwright-core";
import { expect, test } from "vitest";
import { createScore, writeAt } from "../../src/web/music";
import { button, current, scene } from "./accessible";
import { openStored, reloadStored } from "./stored-project";

async function revision(page:Page,id:string,value:number) {
  await page.waitForFunction(({id,value})=>{
    const raw=localStorage.getItem("solano:obra:"+id);
    return raw && localStorage.getItem("solano:atual")===id && JSON.parse(raw).project.score.revision===value;
  },{id,value});
  return current(page);
}

// As áreas de compasso reservam 50 unidades SVG sobre a linha inferior.
// Um passo diatônico mede metade do espaço de 10 unidades entre linhas.
async function step(head:Locator) {
  return head.evaluate(element=>{
    const box=(element as SVGRectElement).getBBox();
    const measure=element.closest("svg")!.querySelector<SVGRectElement>("[data-measure-id]")!;
    const bottom=measure.y.baseVal.value+50;
    return (bottom-box.y-box.height/2)/5;
  });
}

test("SM-50 · a cabeça do piano na outra pauta seleciona a nota original pelo ID mesmo com a outra mão ocupada",()=>scene(async page=>{
  await page.setViewportSize({width:1440,height:960});
  const p=createScore("Pautas do piano","piano",1);
  const upper=p.score.parts[0]!, lower=upper.staves![0]!;
  const right=upper.measures[0]!.voices[0]!, left=lower.measures[0]!.voices[0]!;
  const id=writeAt(right,[0,1],[1,4],60);
  const other=writeAt(left,[0,1],[1,4],43);
  await openStored(page,p);
  const row=(staff:string)=>page.locator('[data-staff="'+staff+'"]');
  const event=(key:string)=>'[data-event-id="'+key+'"]';
  const origin=row(upper.id).locator(event(id));
  const target=row(lower.id).locator(event(id));
  const simultaneous=row(lower.id).locator(event(other));
  await origin.waitFor();
  await simultaneous.waitFor();
  const before=await current(page);
  expect(before.score.id).toBe(p.score.id);
  expect(await step(origin)).toBeCloseTo(-2,2);
  await origin.click();
  const move=button(page,"Mostrar na outra pauta");
  const back=button(page,"Mostrar na pauta original");
  expect(await move.count(),"O piano precisa oferecer a troca de pauta para a nota selecionada").toBe(1);
  await move.click();
  const changed=await revision(page,before.score.id,before.score.revision+1);
  const wanted=structuredClone(before);
  wanted.score.revision++;
  Object.assign(wanted.score.parts[0]!.measures[0]!.voices[0]!.events[0]!,{crossStaff:true});
  expect(changed).toEqual(wanted);
  await target.waitFor();
  expect(await page.locator(event(id)).count()).toBe(1);
  expect(await origin.count()).toBe(0);
  expect(await step(target)).toBeCloseTo(10,2);
  expect(await step(simultaneous)).toBeCloseTo(0,2);

  // Sair da nota transferida antes de clicar na cabeça, evitando que a
  // seleção anterior faça a prova passar mesmo se a identificação falhar.
  await simultaneous.click();
  await move.waitFor();
  expect(await row(lower.id).locator(".part-name").getAttribute("aria-pressed")).toBe("true");
  await target.click();
  await back.waitFor();
  expect(await row(upper.id).locator(".part-name").getAttribute("aria-pressed")).toBe("true");
  expect(await current(page)).toEqual(changed);
  await mkdir("build/qa",{recursive:true});
  await page.screenshot({path:"build/qa/piano-pautas-1440.png",scale:"css"});
  await back.click();
  const restored=await revision(page,before.score.id,before.score.revision+2);
  expect(restored).toEqual({...before,score:{...before.score,revision:before.score.revision+2}});
  await origin.waitFor();
  expect(await step(origin)).toBeCloseTo(-2,2);
  expect(await target.count()).toBe(0);
  await page.keyboard.press("Control+z");
  expect(await revision(page,before.score.id,before.score.revision+1)).toEqual(changed);
  await target.waitFor();
  expect(await page.locator(event(id)).count()).toBe(1);
  await reloadStored(page,before.score.id);
  await target.waitFor();
  expect(await current(page)).toEqual(changed);
  expect(await page.locator(event(id)).count()).toBe(1);
  expect(await origin.count()).toBe(0);
  expect(await step(target)).toBeCloseTo(10,2);
}),40000);
