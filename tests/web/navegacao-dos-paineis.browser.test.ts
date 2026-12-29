import type { Page } from "playwright-core";
import { expect,test } from "vitest";
import { midiBytes } from "../../src/core/play/midi";
import { createScore,writeAt } from "../../src/web/music";
import { button,current,dialog,enter,focus,scene,tab } from "./accessible";
import { openStored } from "./stored-project";

const sizes=[[360,800],[512,384],[1440,960]] as const;

async function settle(page:Page) {
  await page.evaluate(()=>new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
}

for (const [width,height] of sizes) {
  test("SM-57 · trocar a parte ativa e alcançar os extremos da ordem sem perder o teclado em "+width+" px",()=>scene(async page=>{
    await page.setViewportSize({width,height});
    const p=createScore("Três partes",["flute","clarinet","guitar"],2);
    await openStored(page,p);
    await page.locator(".staff svg").first().waitFor();
    await enter(page,button(page,"Instrumentos"));
    const panel=dialog(page,"Instrumentos");
    const pick=panel.getByRole("combobox",{name:"Parte ativa"});
    await tab(page,pick);
    for(const [key,index] of [["ArrowDown",1],["ArrowDown",2],["ArrowUp",1]] as const) {
      await page.keyboard.press(key);
      await settle(page);
      expect.soft(await pick.inputValue()).toBe(p.score.parts[index]!.id);
      await focus(pick,"Manter o seletor ativo ao exibir os campos da parte "+(index+1));
    }
    const preview=panel.getByRole("region",{name:"Prévia da ordem"});
    for(const [direction,number] of [["Subir parte",1],["Descer parte",3]] as const) {
      const move=button(page,direction);
      await enter(page,move);
      await settle(page);
      await focus(move,"Anunciar o limite sem perder o foco");
      expect.soft(await move.isDisabled()).toBe(true);
      const result=await preview.innerText();
      expect(result).toContain("Da posição 2 para a "+number);
      await page.keyboard.press("Enter");
      expect(await preview.innerText()).toBe(result);
      await enter(page,button(page,"Cancelar movimento"));
      expect(await preview.count()).toBe(0);
    }
    await page.keyboard.press("Escape");
    await panel.waitFor({state:"hidden"});
    expect(await current(page)).toEqual(p);
  }),42000);

  test("SM-57 · anunciar o compasso e reter o foco nas duas pontas da prévia MIDI em "+width+" px",()=>scene(async page=>{
    await page.setViewportSize({width,height});
    const original=createScore("Antes da prévia","flute",1);
    await openStored(page,original);
    await page.locator(".staff svg").first().waitFor();
    const sample=createScore("Dois ataques","flute",2);
    for(const [i,m] of sample.score.parts[0]!.measures.entries()) writeAt(m.voices[0]!,[0,1],[1,4],60+2*i);
    await page.locator("input[type=file]").setInputFiles({
      name:"dois-compassos.mid",mimeType:"audio/midi",buffer:Buffer.from(midiBytes(sample)),
    });
    const preview=page.getByRole("region",{name:"Prévia da importação"});
    const counter=preview.locator(".import-bars");
    await counter.waitFor();
    for (const [direction,number] of [["Próximo compasso",2],["Compasso anterior",1]] as const) {
      const move=button(page,direction);
      await enter(page,move);
      await settle(page);
      await focus(move,"O limite da prévia não deve expulsar o teclado");
      expect(await move.isDisabled()).toBe(true);
      const text="Compasso "+number+" de 2";
      expect.soft(await counter.getByRole("status").allTextContents()).toEqual([text]);
      await page.keyboard.press("Enter");
      expect(await counter.innerText()).toContain(text);
      expect(await preview.getByRole("img",{name:new RegExp("compasso "+number,"i")}).count()).toBe(1);
    }
    await page.keyboard.press("Escape");
    await preview.waitFor({state:"hidden"});
    expect(await current(page)).toEqual(original);
  }),42000);
}
