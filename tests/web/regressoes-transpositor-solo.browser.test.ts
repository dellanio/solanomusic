import { readFile } from "node:fs/promises";
import type { Page } from "playwright-core";
import { expect, test } from "vitest";
import { createScore, writeAt } from "../../src/web/music";
import { messages } from "../core/play/sample";
import { button, current, dialog, scene, tab } from "./accessible";
import { openStored, reloadStored } from "./stored-project";

async function readSound(page:Page) {
  await button(page,"Exportar").first().click();
  const panel=dialog(page,"Exportar");
  const [download]=await Promise.all([
    page.waitForEvent("download"),
    panel.getByRole("button",{name:/^Baixar MIDI,/,exact:true}).click(),
  ]);
  const data=await readFile(await download.path());
  const attacks=messages(data).slice(1).flat().filter(e=>e.status>>4===9 && e.data[1]!>0);
  expect(attacks.map(e=>e.data[0])).toEqual([60]);
  if (await panel.isVisible()) await page.keyboard.press("Escape");
  await panel.waitFor({state:"hidden"});
}

for (const touch of [true,false]) {
  const size=touch?"toque em 360 px":"teclado em 1440 px";
  test("M08 · clarinete isolado alterna a leitura sem criar revisão · "+size,()=>scene(async page=>{
    if (!touch) await page.setViewportSize({width:1440,height:960});
    const p=createScore("Clarinete isolado","clarinet",1);
    const id=writeAt(p.score.parts[0]!.measures[0]!.voices[0]!,[0,1],[1,4],60);
    await openStored(page,p);
    const head=page.locator('.staff [data-event-id="'+id+'"]').first();
    await head.waitFor();
    const strip=page.getByRole("group",{name:"Grade e partes"});
    expect(await strip.count(),"A parte transpositora isolada precisa de uma troca de vista temporária").toBe(1);
    const toggle=(name:string)=>strip.getByRole("button",{name,exact:true});
    const label=page.getByRole("status").filter({hasText:/Altura escrita Ré4.*Som real Dó4/});
    expect(await label.count()).toBeGreaterThan(0);
    const raw=()=>page.evaluate(key=>localStorage.getItem("solano:obra:"+key),p.score.id);
    const original=await raw();
    const height=()=>head.getAttribute("y").then(Number);
    const written=await height();
    for (const name of ["Altura escrita","Som real"]) {
      const control=toggle(name);
      await control.waitFor();
      expect(await control.getAttribute("aria-pressed")).toBe(String(name==="Som real"));
      if (!touch) await tab(page,control);
      const uncovered=await control.evaluate(el=>{
        const r=el.getBoundingClientRect();
        const target=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
        return r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight && el.contains(target);
      });
      expect(uncovered,"O controle deve ser alcançável sem outra janela por cima").toBe(true);
      if (touch) await control.tap();
      else await page.keyboard.press("Enter");
      await toggle(name==="Altura escrita"?"Som real":"Altura escrita").waitFor();
      if (name==="Altura escrita") expect(await height()).toBeGreaterThan(written);
      else expect(await height()).toBe(written);
      await readSound(page);
      expect(await raw()).toBe(original);
      expect(await current(page)).toEqual(p);
    }
    await reloadStored(page,p.score.id);
    await toggle("Altura escrita").waitFor();
    expect(await height()).toBe(written);
    expect(await current(page)).toEqual(p);
  },touch),45000);
}
