import { mkdir } from "node:fs/promises";
import type { Page } from "playwright-core";
import { expect, test } from "vitest";
import { displayPitch } from "../../src/core/pitch";
import { createScore } from "../../src/web/music";
import { button, check, current, dialog, scene } from "./accessible";
import { openStored } from "./stored-project";

async function setup(page: Page) {
  const p = createScore("Escala do teclado", "flute", 1);
  await openStored(page, p);
  await page.locator(".staff svg").first().waitFor();
  if (!(await button(page, "Entrada MIDI").isVisible())) {
    await button(page, "Página").click();
    await dialog(page, "Página e exercícios").waitFor();
  }
  await button(page, "Entrada MIDI").click();
  const panel = dialog(page, "Entrada MIDI");
  await panel.waitFor();
  return { p, panel };
}

test("SM-39 · navegar pelas 128 teclas, incluindo a oitava incompleta, e escrever os dois extremos", () => scene(async page => {
  const { p, panel } = await setup(page);
  const lower = button(page, "− Oitava");
  const higher = button(page, "+ Oitava");
  const keys = panel.getByRole("group", { name: "Notas em som real" }).getByRole("button");
  for (let n = 0; n < 5; n++) await lower.click();
  expect(await lower.isDisabled()).toBe(true);
  const names: string[] = [];
  for (let n = -1; n <= 9; n++) {
    if (n > -1) {
      expect(await higher.isEnabled(), "O teclado precisa alcançar Sol9, MIDI 127").toBe(true);
      await higher.click();
    }
    names.push(...await keys.evaluateAll(nodes => nodes.map(el => el.getAttribute("aria-label") ?? "")));
  }
  expect(await higher.isDisabled()).toBe(true);
  expect(names).toEqual(Array.from({length:128},(_,midi) => displayPitch(midi,{writtenOffset:0},"concert").replace(/-?\d+$/, " $&")));
  expect(await current(page)).toEqual(p);
  await button(page, "Sol 9").click();
  for (let n = 0; n < 10; n++) await lower.click();
  await button(page, "Dó -1").click();
  const after = await current(page);
  expect(after.score.revision).toBe(2);
  expect(after.score.parts[0]!.measures[0]!.voices[0]!.events.slice(0,2)).toMatchObject([
    {kind:"note",midi:127,start:[0,1],duration:[1,4]},
    {kind:"note",midi:0,start:[1,4],duration:[1,4]},
  ]);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+z");
  const previous = await current(page);
  expect(previous.score.parts[0]!.measures[0]!.voices[0]!.events.filter(e => e.kind === "note"))
    .toEqual([after.score.parts[0]!.measures[0]!.voices[0]!.events[0]]);
}, true), 40000);

test("SM-39 · desconexão e reconexão da entrada, teclado disponível e nenhuma captura após fechar", () => scene(async page => {
  const { p, panel } = await setup(page);
  await page.evaluate(() => {
    const port = Object.assign(new EventTarget(), { state: "connected" });
    const access = Object.assign(new EventTarget(), { inputs: new Map([["ensaio", port]]) });
    Object.defineProperty(navigator, "requestMIDIAccess", { configurable: true, value: async () => access });
    window.addEventListener("mudar-entrada", () => {
      port.state = port.state === "connected" ? "disconnected" : "connected";
      access.dispatchEvent(new Event("statechange"));
    });
    window.addEventListener("tocar-entrada", () => {
      for (const bytes of [[0x90, 61, 110], [0x80, 61, 80], [0x90, 61, 0]]) {
        port.dispatchEvent(Object.assign(new Event("midimessage"), { data: Uint8Array.from(bytes) }));
      }
    });
  });
  const emit = (name: string) => page.evaluate(n => window.dispatchEvent(new Event(n)), name);
  await button(page, "Conectar MIDI").click();
  await button(page, "Desconectar MIDI").waitFor();
  await emit("mudar-entrada");
  const state = panel.locator('[role="status"]');
  await state.filter({ hasText: /nenhuma entrada|desconectad/i }).waitFor();
  expect(await state.innerText()).toMatch(/teclado virtual/i);
  await emit("tocar-entrada");
  expect(await current(page)).toEqual(p);
  await check(page, "teclado-sem-dispositivo");
  await mkdir("build/qa", {recursive:true});
  await page.screenshot({path:"build/qa/midi-desconectado-360.png", scale:"css"});
  await button(page, "Dó 4").click();
  await emit("mudar-entrada");
  await state.filter({ hasText: /MIDI conectad/i }).waitFor();
  await emit("tocar-entrada");
  const after = await current(page);
  expect(after.score.revision).toBe(2);
  expect(after.score.parts[0]!.measures[0]!.voices[0]!.events.slice(0,2)).toMatchObject([
    {kind:"note",midi:60}, {kind:"note",midi:61},
  ]);
  await page.keyboard.press("Escape");
  await panel.waitFor({state:"hidden"});
  await emit("tocar-entrada");
  expect(await current(page)).toEqual(after);
}, true), 35000);

test("SM-39 · soltar Dó4 não duplica a nota e a recusa de permissão mantém o teclado virtual e a digitação", () => scene(async page => {
  await page.setViewportSize({width:1440,height:940});
  const { panel } = await setup(page);
  await page.evaluate(() => {
    const port = Object.assign(new EventTarget(), { state: "connected" });
    const access = Object.assign(new EventTarget(), { inputs: new Map([["teclas", port]]) });
    let requests = 0;
    Object.defineProperty(navigator, "requestMIDIAccess", { configurable: true, value: async () => {
      if (++requests > 1) throw new DOMException("Acesso recusado na prova", "NotAllowedError");
      return access;
    } });
    window.addEventListener("do-central", () => {
      for (const bytes of [[0x90, 60, 96], [0x80, 60, 32]]) {
        port.dispatchEvent(Object.assign(new Event("midimessage"), { data: Uint8Array.from(bytes) }));
      }
    });
  });
  await button(page, "Conectar MIDI").click();
  await button(page, "Desconectar MIDI").waitFor();
  const attack = () => page.evaluate(() => window.dispatchEvent(new Event("do-central")));
  await attack();
  const first = await current(page);
  expect(first.score.revision).toBe(1);
  expect(first.score.parts[0]!.measures[0]!.voices[0]!.events.filter(e => e.kind === "note"))
    .toEqual([expect.objectContaining({ midi:60, start:[0,1], duration:[1,4] })]);
  await button(page, "Desconectar MIDI").click();
  await button(page, "Conectar MIDI").click();
  const notice = panel.locator('[role="status"]').filter({hasText:/recusado/i});
  await notice.waitFor();
  expect(await notice.innerText()).toMatch(/teclado virtual/i);
  await attack();
  expect(await current(page)).toEqual(first);
  await button(page, "Ré 4").click();
  const second = await current(page);
  expect(second.score.revision).toBe(2);
  expect(second.score.parts[0]!.measures[0]!.voices[0]!.events[1]).toMatchObject({midi:62,start:[1,4]});
  await page.keyboard.press("Escape");
  await panel.waitFor({state:"hidden"});
  await page.keyboard.press("e");
  const pitch = dialog(page,"Inserir nota");
  await pitch.getByText("Mi4",{exact:true}).waitFor();
  await page.keyboard.press("Escape");
  await pitch.waitFor({state:"hidden"});
  expect(await current(page)).toEqual(second);
}), 30000);

for (const width of [360,1440]) {
  test("SM-39 · conectar o primeiro aparelho sem repetir a permissão em " + width + " px", () => scene(async page => {
    await page.setViewportSize({width,height:width===360?800:940});
    const { p, panel } = await setup(page);
    await page.evaluate(() => {
      const port = Object.assign(new EventTarget(), { state: "connected" });
      const access = Object.assign(new EventTarget(), { inputs: new Map() });
      let requests = 0;
      Object.defineProperty(navigator,"requestMIDIAccess",{value: async () => {
        if (++requests > 1) throw new Error("Permissão já concedida nesta janela");
        return access;
      }});
      window.addEventListener("chegou-midi",()=>{
        access.inputs.set("teclado",port);
        access.dispatchEvent(new Event("statechange"));
      });
      window.addEventListener("ataque-midi",()=>{
        for (const bytes of [[0x90,60,90],[0x80,60,0],[0x90,60,90],[0x90,60,0]])
          port.dispatchEvent(Object.assign(new Event("midimessage"),{data:Uint8Array.from(bytes)}));
      });
    });
    const emit = (name: string) => page.evaluate(n => window.dispatchEvent(new Event(n)), name);
    await button(page,"Conectar MIDI").click();
    const status = panel.locator('[role="status"]');
    await status.filter({hasText:/nenhuma entrada/i}).waitFor();
    expect(await button(page,"Desconectar MIDI").isVisible()).toBe(true);
    await check(page,"midi-aguardando-"+width);
    await mkdir("build/qa",{recursive:true});
    await page.screenshot({path:"build/qa/midi-aguardando-"+width+".png",scale:"css"});
    expect(await current(page)).toEqual(p);
    await button(page,"Ré 4").click();
    await emit("chegou-midi");
    await emit("chegou-midi");
    await status.filter({hasText:/^Entrada MIDI conectada/}).waitFor();
    await emit("ataque-midi");
    const after = await current(page);
    expect(after.score.revision).toBe(3);
    expect(after.score.parts[0]!.measures[0]!.voices[0]!.events.slice(0,3)).toMatchObject([
      {kind:"note",midi:62,start:[0,1]}, {kind:"note",midi:60,start:[1,4]}, {kind:"note",midi:60,start:[1,2]},
    ]);
    await button(page,"Desconectar MIDI").click();
    await emit("chegou-midi");
    await emit("ataque-midi");
    expect(await current(page)).toEqual(after);
  },width===360),35000);
}
