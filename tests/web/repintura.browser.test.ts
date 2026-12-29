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

for (const instrument of ["flute", "guitar"] as const)
  test("SM-58 · medir cabeças depois de desenhar os quatro compassos · " + instrument, () => scene(async page => {
  await page.setViewportSize({ width: 1440, height: 960 });
  const p = createScore("Quatro compassos", instrument, 4);
  const chord = instrument === "guitar";
  for (const bar of p.score.parts[0]!.measures) {
    const voice = bar.voices[0]!;
    writeAt(voice, [0, 1], [1, 1], chord ? 60 : 66);
    if (chord) Object.assign(voice.events[0]!, {
      tab: { string: 4, fret: 10 }, extra: [64, 67],
      extraTabs: [{ string: 1, fret: 0 }, { string: 3, fret: 12 }],
    });
  }
  await page.addInitScript(() => {
    const read = SVGGraphicsElement.prototype.getBBox;
    const byRow = new WeakMap<SVGSVGElement, number[]>();
    Object.assign(window, { byRow });
    SVGGraphicsElement.prototype.getBBox = function (...args) {
      const svg = this.ownerSVGElement;
      if (svg && this.matches(".vf-notehead > text")) {
        let records = byRow.get(svg);
        if (!records) byRow.set(svg, records = []);
        records.push(svg.querySelectorAll(".vf-notehead").length);
      }
      return read.apply(this, args);
    };
  });
  await openStored(page, p);
  const svg = page.locator(".staff svg").first();
  await svg.locator("[data-event-id]").first().waitFor();
  const result = await svg.evaluate(el => {
    const { byRow } = window as Window & { byRow?: WeakMap<Element, number[]> };
    return { count: el.querySelectorAll("[data-event-id]").length, reads: byRow?.get(el) };
  });
  const count = chord ? 12 : 4;
  expect(result.count).toBe(count);
  expect(result.reads).toEqual(Array(count).fill(count));
  if (chord) {
    const centers = await svg.evaluate(el => {
      const hits = [...el.querySelectorAll<SVGRectElement>("[data-event-id]")];
      const tabs = [...el.querySelectorAll<SVGTextElement>("[data-tab-event]")];
      return tabs.map((tab, i) => ({
        id: tab.dataset.tabEvent,
        hit: hits[i]!.dataset.eventId,
        fret: tab.textContent,
        shift: Number(tab.getAttribute("x")) - Number(hits[i]!.getAttribute("x")) - 9,
      }));
    });
    expect(centers).toHaveLength(12);
    for (const [i, entry] of centers.entries()) {
      const id = p.score.parts[0]!.measures[Math.floor(i / 3)]!.voices[0]!.events[0]!.id;
      expect(entry).toMatchObject({ id, hit: id, fret: ["10", "0", "12"][i % 3] });
      expect(entry.shift).toBeCloseTo(0, 2);
    }
  }
  expect(await current(page)).toEqual(p);
}), 30000);
