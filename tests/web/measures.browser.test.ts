import { mkdir } from "node:fs/promises";
import { expect, test } from "vitest";
import type { Page } from "playwright-core";
import { createScore, writeAt } from "../../src/web/music";
import { openStored, reloadStored } from "./stored-project";
import { button, check, current, dialog, duet, scene } from "./accessible";

async function openMeasures(page: Page) {
  await button(page, "Página").click();
  await dialog(page, "Página e exercícios").getByRole("button", { name: "Compassos", exact: true }).click();
  const panel = dialog(page, "Estrutura dos compassos");
  await panel.waitFor();
  return panel;
}

test("insere colunas no dueto em uma única revisão depois da prévia e permite desfazer", () => scene(async page => {
  await duet(page);
  const before = await current(page);
  const panel = await openMeasures(page);
  await panel.getByRole("combobox", { name: "Operação", exact: true }).selectOption({ label: "Inserir depois" });
  await panel.getByLabel("Quantidade de compassos").fill("2");
  await button(page, "Ver prévia").click();
  await panel.getByText(/2 partes/).first().waitFor();
  expect(await current(page)).toEqual(before);
  await check(page, "compassos-previa");
  await mkdir("build/qa", {recursive:true});
  for (const width of [360,768,1024,1440]) {
    await page.setViewportSize({width,height:width===360?800:960});
    await page.evaluate(async()=>{await document.fonts.ready;await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({path:"build/qa/compassos-"+width+".png",scale:"css"});
  }
  await button(page, "Aplicar alteração").click();
  await panel.waitFor({ state: "hidden" });
  const after = await current(page);
  expect(after.score.revision).toBe(before.score.revision + 1);
  for (const [i, part] of after.score.parts.entries()) {
    expect(part.measures).toHaveLength(before.score.parts[i]!.measures.length + 2);
    expect(part.measures[3]!.id).toBe(before.score.parts[i]!.measures[1]!.id);
  }
  await button(page, "Desfazer").click();
  expect((await current(page)).score.parts).toEqual(before.score.parts);
}), 35000);

test("a ordem impressa inclui a segunda metade antes de Fine ao dividir e ao unir", () => scene(async page => {
  const p = createScore("Fim do trecho", ["flute"], 3);
  const bars = p.score.parts[0]!.measures;
  const voice = bars[1]!.voices[0]!;
  bars[1]!.startNumber = 42;
  writeAt(voice, [0,1], [1,1], 67);
  Object.assign(voice.events[0]!, { lyrics: ["Ar"], marks: ["fine"] });
  await openStored(page, p);
  await page.locator(".staff svg").first().waitFor();

  async function edit(operation: "split" | "join", order: string) {
    const before = await current(page);
    const panel = await openMeasures(page);
    await panel.getByLabel("Operação", { exact: true }).selectOption(operation);
    await panel.getByLabel("Posição na grade").fill("2");
    if (operation === "split") await panel.getByLabel("Duração da primeira parte").fill("1/2");
    await button(page, "Ver prévia").click();
    const preview = panel.getByRole("region", { name: "Prévia da alteração" });
    await preview.getByText("Ordem de execução").click();
    expect(await preview.locator("details p").innerText()).toBe(order);
    expect(await current(page)).toEqual(before);
    await button(page, "Aplicar alteração").click();
    await panel.waitFor({state:"hidden"});
    const after = await current(page);
    expect(after.score.revision).toBe(before.score.revision + 1);
    return after;
  }

  const split = await edit("split", "1 → 42 → 43");
  const divided = split.score.parts[0]!.measures;
  expect(divided[1]).toMatchObject({ id: bars[1]!.id, startNumber: 42, meter: [2,4] });
  expect(divided[1]!.voices[0]!.events[0]).toMatchObject({ id: voice.events[0]!.id, marks:["tie"], lyrics:["Ar"] });
  expect(divided[2]!.voices[0]!.events[0]).toMatchObject({ midi: 67, marks:["fine"] });
  expect(divided[2]!.voices[0]!.events[0]).not.toHaveProperty("lyrics");
  const joined = await edit("join", "1 → 42");
  expect(joined.score.parts[0]!.measures.map(m=>m.id)).toEqual(bars.map(m=>m.id));
  await button(page, "Desfazer").click();
  expect((await current(page)).score.parts).toEqual(split.score.parts);
  await reloadStored(page, p.score.id);
  await page.locator(".staff svg").first().waitFor();
  expect((await current(page)).score.parts).toEqual(split.score.parts);
}, true), 35000);

test("a prévia de exclusão exige confirmação e fica inválida ao trocar de compasso", () => scene(async page => {
  await duet(page);
  const before = await current(page);
  const panel = await openMeasures(page);
  await panel.getByRole("combobox", { name: "Operação", exact: true }).selectOption({ label: "Excluir" });
  await button(page, "Ver prévia").click();
  expect(await button(page, "Aplicar alteração").isDisabled()).toBe(true);
  await panel.getByRole("checkbox", { name: /Confirmo a exclusão/ }).check();
  expect(await button(page, "Aplicar alteração").isEnabled()).toBe(true);
  await panel.getByLabel("Posição na grade", { exact: true }).fill("2");
  expect(await button(page, "Aplicar alteração").count()).toBe(0);
  await panel.getByRole("button", { name: "Cancelar", exact: true }).click();
  expect(await current(page)).toEqual(before);
}), 35000);
