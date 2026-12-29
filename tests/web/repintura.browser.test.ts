import { expect,test } from "vitest";
import { createScore,writeAt } from "../../src/web/music";
import { openStored } from "./stored-project";
import { current,scene } from "./accessible";

for(const width of [360,1440]) test("SM-58 · navegar só repinta a pauta de origem e destino em "+width+" px",()=>scene(async page=>{
  await page.setViewportSize({width,height:width===360?800:960});
  const p=createScore("Ensaio de seleção",["flute","clarinet"],4);
  for(const part of p.score.parts) {
    const voice=part.measures[0]!.voices[0]!;
    writeAt(voice,[0,1],[1,4],60);
    writeAt(voice,[1,4],[1,4],62);
  }
  await openStored(page,p);
  const first=page.locator(".workspace .system").first();
  const high=first.locator(".staff svg").first(),low=first.locator(".staff svg").nth(1);
  const mark=".staff-selection line";
  await low.locator(".vf-notehead").first().waitFor();
  await high.locator(mark).waitFor({state:"attached"});
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(done=>
    requestAnimationFrame(()=>requestAnimationFrame(done)))});
  const held=await low.elementHandle();
  await low.evaluate(svg=>{
    const trace={changes:0};
    const recorder=new MutationObserver(rows=>{
      for(const mutation of rows) {
        if(mutation.type==="childList" && [...mutation.addedNodes,...mutation.removedNodes].some(el=>
          el instanceof Element && el.matches(".staff-selection,.staff-selection *"))) trace.changes++;
        if(mutation.type==="attributes" && mutation.attributeName==="style") trace.changes++;
      }
    });
    recorder.observe(svg,{attributes:true,childList:true,subtree:true});
    Object.assign(svg,{trace});
  });
  const before=await high.locator(mark).getAttribute("x1");
  await page.keyboard.press("ArrowRight");
  await expect.poll(()=>high.locator(mark).getAttribute("x1")).not.toEqual(before);
  await page.keyboard.press("ArrowLeft");
  await expect.poll(()=>high.locator(mark).getAttribute("x1")).toEqual(before);
  expect(await held!.evaluate(svg=>svg.isConnected)).toBe(true);
  const changes=await low.evaluate(svg=>(svg as SVGSVGElement & {trace:{changes:number}}).trace.changes);
  console.log("SM_58_REPINTURAS",width,changes);
  expect(changes).toBe(0);
  await first.getByRole("button",{name:/Selecionar Clarinete/}).first().click();
  await low.locator(mark).waitFor({state:"attached"});
  expect(await high.locator(mark).count()).toBe(0);
  await first.getByRole("button",{name:/Selecionar Flauta/}).first().click();
  await high.locator(mark).waitFor({state:"attached"});
  expect(await low.locator(mark).count()).toBe(0);
  expect((await current(page)).score).toEqual(p.score);
},width===360),30000);
