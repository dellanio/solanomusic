import { expect, test } from "vitest";
import { chromium } from "playwright-core";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { createScore, writeAt } from "../../src/web/music";
import { fraction } from "../../src/core/time";

test("SM-36 acidente altera a largura do grupo, sem deslocar seleção ou TAB da cabeça",async()=>{
  const fixture=createScore("Referência de alinhamento","guitar",1);
  const voice=fixture.score.parts[0]!.measures[0]!.voices[0]!;
  // Primeiro sustenido, repetição sem sinal, bequadro e novo sustenido na mesma posição.
  [58,58,57,58].forEach((midi,i)=>writeAt(voice,fraction(i,4),[1,4],midi));
  const browser=await chromium.launch(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {channel:"chrome"});
  try {
    const page=await browser.newPage({offline:true,viewport:{width:1440,height:1000}});
    await page.addInitScript(p=>{
      localStorage.setItem("solano:atual",p.score.id);
      localStorage.setItem("solano:obra:"+p.score.id,JSON.stringify({project:p,updated:Date.now()}));
    },fixture);
    await page.goto(pathToFileURL(resolve("dist/index.html")).href);
    const sheet=page.locator(".staff svg").first();
    await sheet.locator("[data-tab-event]").first().waitFor({timeout:5000});
    const points=await sheet.evaluate((svg,ids)=>{
      // Cada nota do exercício ocupa um instante distinto. Ordenar pelo glifo
      // da cabeça para não usar a própria área de seleção como referência.
      const glyphs=Array.from(svg.querySelectorAll<SVGTextElement>("text"))
        .filter(t=>t.textContent==="\uE0A4")
        .sort((a,b)=>a.getBBox().x-b.getBBox().x);
      if (glyphs.length!==ids.length) throw new Error("Quantidade inesperada de cabeças de semínima.");
      const center=(element:SVGGraphicsElement)=>{
        const box=element.getBBox();
        return box.x+box.width/2;
      };
      return ids.map((id,index)=>{
        const glyph=glyphs[index]!;
        const parent=glyph.parentElement as unknown as SVGGraphicsElement;
        const hit=svg.querySelector<SVGRectElement>('[data-event-id="'+id+'"]')!;
        const tab=svg.querySelector<SVGTextElement>('[data-tab-event="'+id+'"]')!;
        return {
          modifiers:parent.querySelectorAll("text").length-1,
          shift:center(parent)-center(glyph),
          hit:center(hit)-center(glyph),
          tab:Number(tab.getAttribute("x"))-center(glyph),
        };
      });
    },voice.events.map(e=>e.id));
    console.log("SM36-ALINHAMENTO",JSON.stringify(points));
    expect(points.map(p=>p.modifiers)).toEqual([1,0,1,1]);
    expect(points[0]!.shift).toBeLessThan(-1);
    expect(points[1]!.shift).toBeCloseTo(0,2);
    for (const p of points) {
      expect.soft(p.hit).toBeCloseTo(0,2);
      expect.soft(p.tab).toBeCloseTo(0,2);
    }
  } finally { await browser.close(); }
},30000);
