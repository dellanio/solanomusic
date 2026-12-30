import { mkdir } from "node:fs/promises";
import type { Locator } from "playwright-core";
import { expect, test } from "vitest";
import { displayPitch } from "../../src/core/pitch";
import { createScore } from "../../src/web/music";
import { button, check, current, dialog, focus, scene, tab } from "./accessible";
import { openStored } from "./stored-project";

/** As áreas de toque podem compartilhar uma borda. A faixa visível das
 * teclas pretas precisa de espaço livre, medido na imagem do teclado. */
async function blackKeys(keyboard: Locator) {
  const raw = await keyboard.screenshot({scale:"css",animations:"disabled"});
  return keyboard.evaluate(async (_, bytes) => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(bytes)], { type:"image/png" }));
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(bitmap,0,0);
    bitmap.close();
    const row = ctx.getImageData(0,Math.floor(canvas.height/4),canvas.width,1).data;
    let last = -1;
    const gaps: number[] = [];
    for (let x = 0; x < canvas.width; x++) {
      const i = 4*x;
      if (Math.max(row[i]!,row[i+1]!,row[i+2]!) >= 100) continue;
      if (last >= 0 && x > last + 1) gaps.push(x - last - 1);
      last = x;
    }
    return gaps;
  }, [...raw]);
}

function contrastAgainstWhite(rgb: string) {
  const channels = rgb.match(/\d+/g)!.slice(0,3).map(n => {
    const value = Number(n)/255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const luminance = channels[0]! * 0.2126 + channels[1]! * 0.7152 + channels[2]! * 0.0722;
  return 1.05 / (luminance + 0.05);
}

for (const width of [360,720,1440]) {
  test("SM-39 · áreas de toque, contornos e doze teclas em ordem de Tab a " + width + " px", () => scene(async page => {
    await page.setViewportSize({width,height:width === 720 ? 540 : 800});
    const p = createScore("Toque e foco", "flute", 1);
    await openStored(page,p);
    await page.locator(".staff svg").first().waitFor();
    if (!(await button(page,"Entrada MIDI").isVisible())) {
      await button(page,"Página").click();
      await dialog(page,"Página e exercícios").waitFor();
    }
    await button(page,"Entrada MIDI").click();
    const panel = dialog(page,"Entrada MIDI");
    await panel.waitFor();
    await page.evaluate(() => {
      const port = Object.assign(new EventTarget(), {state:"connected"});
      const access = Object.assign(new EventTarget(), {inputs:new Map([["a",port]])});
      Object.defineProperty(navigator,"requestMIDIAccess",{value:async () => access});
    });
    await button(page,"Conectar MIDI").click();
    const stop = button(page,"Desconectar MIDI");
    await stop.waitFor();
    const keyboard = panel.getByRole("group",{name:"Notas em som real"});
    const gap = await stop.evaluate(node => {
      const button = node.getBoundingClientRect();
      const label = node.parentElement!.querySelector("strong")!.getBoundingClientRect();
      return Math.max(button.left-label.right, button.top-label.bottom);
    });
    expect.soft(gap,"Separar o título do botão de conexão").toBeGreaterThanOrEqual(8);
    const spaces = await blackKeys(keyboard);
    expect.soft(spaces,"Devem existir cinco teclas pretas distinguíveis").toHaveLength(4);
    expect.soft(Math.min(...spaces),"Distância entre as superfícies pretas").toBeGreaterThanOrEqual(4);
    expect.soft(await panel.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
    await check(page,"teclas-" + width);
    await tab(page,button(page,"+ Oitava"));
    for (let n=0; n<12; n++) {
      const name = displayPitch(60+n,{writtenOffset:0},"concert").replace(/-?\d+$/," $&");
      await page.keyboard.press("Tab");
      const key = button(page,name);
      await focus(key,name);
      const state = await key.evaluate(node => {
        const rect = node.getBoundingClientRect();
        const style = getComputedStyle(node);
        const white = !!node.textContent;
        return {width:rect.width,height:rect.height,white,
          ink:white ? style.color : style.backgroundColor, outline:style.outlineColor};
      });
      expect.soft(state.width,name + " · largura").toBeGreaterThanOrEqual(44);
      expect.soft(state.height,name + " · altura").toBeGreaterThanOrEqual(44);
      expect.soft(contrastAgainstWhite(state.ink),name + " · contraste da tecla").toBeGreaterThanOrEqual(state.white ? 4.5 : 3);
      expect.soft(contrastAgainstWhite(state.outline),name + " · contraste do foco").toBeGreaterThanOrEqual(3);
      if (n === 3) {
        await mkdir("build/qa",{recursive:true});
        await page.screenshot({path:"build/qa/midi-foco-" + width + ".png",scale:"css"});
      }
    }
    expect(await current(page)).toEqual(p);
  },width===360),35000);
}
