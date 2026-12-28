import { mkdir } from "node:fs/promises";
import type { Page } from "playwright-core";
import { expect, test } from "vitest";
import { createScore, writeAt } from "../../src/web/music";
import { openStored } from "./stored-project";
import { button, check, current, dialog, scene } from "./accessible";

async function openRegion(page: Page) {
  await page.keyboard.press("Control+s");
  const before = await current(page);
  await button(page, "Página").click();
  await dialog(page, "Página e exercícios").getByRole("button", { name: "Região", exact: true }).click();
  const panel = dialog(page, "Editar região");
  await panel.waitFor();
  const field = (name: string) => panel.getByLabel(name, { exact: true });
  await field("Compasso inicial").fill("1");
  await field("Início no compasso").fill("0/1");
  await field("Compasso final").fill("1");
  await field("Fim no compasso").fill("1/2");
  return { before, panel, field };
}

test("copia quatro colcheias para outra voz com prévia, sem alterar a origem e com um único desfazer", () => scene(async page => {
  const { before, panel, field } = await openRegion(page);
  await field("Voz de destino").fill("2");
  await field("Compasso de destino").fill("1");
  await field("Entrada no destino").fill("1/4");
  await button(page, "Ver prévia").click();
  await button(page, "Aplicar à região").waitFor();
  expect(await current(page)).toEqual(before);
  await check(page, "regiao-copia");
  await mkdir("build/qa", { recursive: true });
  for (const width of [360, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: width === 360 ? 800 : 960 });
    await page.evaluate(async () => { await document.fonts.ready; await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))); });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const viewport=await panel.evaluate(d=>{
      const title=d.querySelector(".modal-heading")!.getBoundingClientRect();
      const preview=d.querySelector(".ms-preview")!.getBoundingClientRect();
      const actions=d.querySelector(".modal-actions")!.getBoundingClientRect();
      const dialog=d.getBoundingClientRect();
      return {title:title.top>=dialog.top-1, preview:preview.top>=title.bottom-1,
        lead:preview.top+60<=actions.top, actions:actions.bottom<=dialog.bottom+1};
    });
    expect.soft(viewport,"a prévia fica visível após mudar para "+width+" px").toEqual({
      title:true,preview:true,lead:true,actions:true,
    });
    await page.screenshot({ path: "build/qa/regiao-" + width + ".png", scale: "css" });
  }
  await button(page, "Aplicar à região").click();
  await panel.waitFor({ state: "hidden" });
  const after = await current(page);
  const voices = after.score.parts[0]!.measures[0]!.voices;
  expect(after.score.revision).toBe(before.score.revision + 1);
  expect(voices[0]).toEqual(before.score.parts[0]!.measures[0]!.voices[0]);
  expect(voices[1]!.events.filter(e => e.kind === "note").map(e => e.start)).toEqual([[1, 4], [3, 8], [1, 2], [5, 8]]);
  await button(page, "Desfazer").click();
  expect((await current(page)).score.parts).toEqual(before.score.parts);
}), 35000);

test("a cópia segue posições e identifica na prévia os compassos renumerados", () => scene(async page => {
  const p = createScore("Renumerar a grade", ["flute"], 3);
  writeAt(p.score.parts[0]!.measures[1]!.voices[0]!, [0,1], [1,2], 67);
  await openStored(page,p);
  await page.locator(".staff svg").first().waitFor();
  await button(page, "Página").click();
  await dialog(page, "Página e exercícios").getByRole("button", { name: "Compassos", exact: true }).click();
  const measures = dialog(page, "Estrutura dos compassos");
  await measures.getByLabel("Operação", { exact: true }).selectOption("renumber");
  await measures.getByLabel("Posição na grade").fill("2");
  await measures.getByLabel("Novo número de referência").fill("42");
  await button(page, "Ver prévia").click();
  expect(await measures.locator(".ms-preview").innerText()).toContain("Compasso 42");
  await button(page, "Aplicar alteração").click();
  await measures.waitFor({state:"hidden"});
  const { before, panel, field } = await openRegion(page);
  const bars = before.score.parts[0]!.measures;
  expect(bars.map(m=>m.id)).toEqual(p.score.parts[0]!.measures.map(m=>m.id));
  expect(bars.map(m=>m.startNumber)).toEqual([undefined,42,undefined]);
  await field("Compasso inicial").fill("2");
  await field("Compasso final").fill("2");
  await field("Compasso de destino").fill("3");
  await field("Entrada no destino").fill("0/1");
  await button(page, "Ver prévia").click();
  const text = await panel.locator(".ms-preview").innerText();
  expect(text).toContain("c. 42 (posição 2)");
  expect(text).toContain("→ c. 43 (posição 3)");
  expect(await panel.evaluate(d=>d.scrollWidth<=d.clientWidth+1)).toBe(true);
  expect(await current(page)).toEqual(before);
  await button(page, "Aplicar à região").click();
  await panel.waitFor({state:"hidden"});
  const after = await current(page);
  expect(after.score.revision).toBe(before.score.revision + 1);
  expect(after.score.parts[0]!.measures[2]!.voices[0]!.events[0]).toMatchObject({ midi:67 });
  await button(page, "Desfazer").click();
  expect((await current(page)).score.parts).toEqual(before.score.parts);
}, true), 35000);

test("filtros em 360 px copiam notas e dinâmica de um Segno sem duplicar o destino do salto", () => scene(async page => {
  const p = createScore("Cópia", ["clarinet", "flute"], 2);
  const source = p.score.parts[0]!.measures[0]!.voices[0]!;
  writeAt(source, [0,1], [1,2], 60);
  Object.assign(source.events[0]!, { chord:"C", lyrics:["A"], marks:["segno","f","accent"] });
  p.score.parts[0]!.measures[1]!.voices[0]!.events[0]!.marks = ["ds"];
  await openStored(page,p);
  await page.locator(".staff svg").first().waitFor();
  const { before, panel, field } = await openRegion(page);
  await field("Pauta de destino").selectOption(p.score.parts[1]!.id);
  await field("Alturas ao colar").selectOption("written");
  await panel.getByText("Filtros da cópia", { exact: true }).click();
  for (const name of ["Texto e letra","Cifras e diagramas","Articulações"]) await field(name).uncheck();
  await button(page, "Ver prévia").click();
  expect(await panel.innerText()).toMatch(/som real Ré4/);
  expect(await panel.innerText()).toMatch(/salto|repetição/i);
  await button(page, "Aplicar à região").click();
  await panel.waitFor({ state:"hidden" });
  const after = await current(page);
  const note = after.score.parts[1]!.measures[1]!.voices[0]!.events[0]!;
  expect(note).toMatchObject({ kind:"note", midi:62, marks:["f"] });
  expect(note).not.toHaveProperty("chord");
  expect(note).not.toHaveProperty("lyrics");
  expect(after.score.parts[0]).toEqual(before.score.parts[0]);
  await button(page, "Desfazer").click();
  expect((await current(page)).score.parts).toEqual(before.score.parts);
}, true), 35000);

test("a remoção exige confirmação. Alterar uma extremidade invalida a prévia no celular", () => scene(async page => {
  const { panel, field, before } = await openRegion(page);
  await panel.getByRole("combobox", { name: "Operação", exact: true }).selectOption({ label: "Remover tempo" });
  await field("Deslocar até o compasso").fill("2");
  await button(page, "Ver prévia").tap();
  expect(await button(page, "Aplicar à região").isDisabled()).toBe(true);
  await panel.getByRole("checkbox", { name: /Confirmo a alteração/ }).check();
  expect(await button(page, "Aplicar à região").isEnabled()).toBe(true);
  await field("Fim no compasso").fill("3/4");
  expect(await button(page, "Aplicar à região").count()).toBe(0);
  await panel.getByRole("button", { name: "Cancelar", exact: true }).tap();
  expect(await current(page)).toEqual(before);
}, true), 35000);
