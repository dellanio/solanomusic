import { mkdir } from "node:fs/promises";
import type { Page } from "playwright-core";
import { expect, test } from "vitest";
import { createScore, writeAt } from "../../src/web/music";
import { button, current, focus, scene } from "./accessible";
import { openStored } from "./stored-project";

async function selected(page: Page, width = 1440) {
  await page.setViewportSize({width, height:width === 360 ? 800 : 960});
  const project = createScore("Articulações", "flute", 2);
  const voice = project.score.parts[0]!.measures[0]!.voices[0]!;
  const id = writeAt(voice, [0,1], [1,4], 65);
  await openStored(page, project);
  await button(page, "Selecionar").click();
  await page.locator('[data-event-id="' + id + '"]').first().click();
  return {project, panel:page.locator('[data-palette="primary"]')};
}

async function settle(page: Page) {
  await page.evaluate(() => new Promise<void>(done =>
    requestAnimationFrame(() => requestAnimationFrame(() => done()))));
}

for (const width of [360, 1440]) {
  test("SM-57 · navegar pelos favoritos mantém a nota e o foco em " + width + " px", () => scene(async page => {
    const {project, panel} = await selected(page, width);
    await page.keyboard.press("Alt+2");
    for (const id of ["accent", "staccato", "tenuto"]) {
      await panel.locator('[data-command="' + id + '"]').click({modifiers:["Alt"]});
    }
    await page.keyboard.press("Alt+8");
    const favorites = panel.getByRole("tab", {name:"Favoritos"});
    const rows = panel.locator(".pa-result");
    const commands = rows.locator(".pa-tool");
    const stars = rows.locator(".pa-star");
    expect(await rows.count()).toBe(3);
    await page.keyboard.press("Tab");
    await focus(commands.first(), "Primeiro comando");
    await page.keyboard.press("ArrowDown");
    await settle(page);
    expect.soft(await current(page), "Navegar não deve transpor a nota").toEqual(project);
    await focus(commands.nth(1), "Segundo comando");
    await page.keyboard.press("ArrowRight");
    await focus(stars.nth(1), "Estrela do segundo comando");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Shift+A");
    await page.keyboard.press("ArrowDown");
    await focus(stars.last(), "Estrela do último comando");
    await page.keyboard.press("ArrowUp");
    await settle(page);
    await focus(stars.nth(1), "Retorno à estrela");
    await mkdir("build/qa", {recursive:true});
    await page.screenshot({path:"build/qa/favoritos-teclado-" + width + ".png",scale:"css"});
    await page.keyboard.press("Space");
    expect(await rows.count()).toBe(2);
    await focus(stars.last(), "Estrela seguinte após retirar o segundo favorito");
    await page.keyboard.press("ArrowLeft");
    await focus(commands.last(), "Comando correspondente");
    await page.keyboard.press("Alt+Enter");
    expect(await rows.count()).toBe(1);
    await focus(commands.first(), "Comando anterior após retirar o último");
    await page.keyboard.press("ArrowUp");
    await focus(favorites, "Retorno à aba");
    await page.keyboard.press("Delete");
    await settle(page);
    expect(await current(page)).toEqual(project);
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await settle(page);
    const applied = await current(page);
    expect(applied.score.parts[0]!.measures[0]!.voices[0]!.events[0]!.marks).toContain("accent");
    await page.keyboard.press("Control+z");
    expect(await current(page)).toEqual(project);
    await page.keyboard.press("Control+k");
    const input = panel.getByRole("searchbox");
    await input.fill("flautas");
    await page.keyboard.press("Backspace");
    expect(await input.inputValue()).toBe("flauta");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Delete");
    await settle(page);
    expect(await current(page)).not.toEqual(project);
  }), 25000);
}

test("SM-57 · só a paleta que removeu o favorito reposiciona o foco", () => scene(async page => {
  const {project, panel} = await selected(page, 1024);
  await page.keyboard.press("Alt+2");
  for (const id of ["accent", "tenuto"]) {
    await panel.locator('[data-command="' + id + '"]').press("Alt+Enter");
  }
  await page.keyboard.press("Alt+8");
  await button(page, "Abrir segunda paleta").click();
  const second = page.locator('[data-palette="secondary"]');
  const tab = second.getByRole("tab", {name:"Favoritos"});
  await tab.click();
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Space");
  await settle(page);
  await focus(second.locator(".pa-star"), "Estrela restante na segunda paleta");
  expect(await panel.locator(".pa-result").count()).toBe(1);
  await page.keyboard.press("Space");
  await settle(page);
  await focus(tab, "Aba da segunda paleta quando a lista esvazia");
  expect(await panel.locator(".pa-empty").count()).toBe(1);
  await page.keyboard.press("Backspace");
  await settle(page);
  expect(await current(page)).toEqual(project);
}), 20000);

test("SM-11 · ajustar a posição não escreve, transpõe ou apaga a nota", () => scene(async page => {
  const {project, panel} = await selected(page);
  const pin = panel.getByRole("button", {name:"Posição da paleta"});
  await pin.click();
  await page.keyboard.press("Tab");
  await focus(button(page, "Fixar à esquerda"), "Posição inicial");
  await page.keyboard.press("ArrowDown");
  await focus(button(page, "Fixar à direita"), "Segunda posição");
  await page.keyboard.press("Shift+A");
  await page.keyboard.press("Delete");
  await settle(page);
  expect.soft(await current(page)).toEqual(project);
  await page.keyboard.press("Escape");
  await focus(pin, "Volta da posição");
  const grip = panel.getByRole("button", {name:"Mover paleta"});
  await grip.press("Shift+ArrowRight");
  expect(await panel.getAttribute("data-moving")).toBe("true");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Tab");
  expect(await panel.getAttribute("data-moving")).toBe("false");
  expect(await panel.getAttribute("data-side")).toBe("left");
  expect(await current(page)).toEqual(project);
}), 20000);

test("SM-11 · a troca entre paleta e bandeja não devolve Delete à partitura", () => scene(async page => {
  const {project, panel} = await selected(page);
  const pin = panel.getByRole("button", {name:"Posição da paleta"});
  for (const width of [360, 1440]) {
    await pin.click();
    await page.keyboard.press("Tab");
    await focus(panel.locator(".pa-position button").first(), "Primeira opção de posição");
    await page.setViewportSize({width, height:800});
    await settle(page);
    await focus(pin, "Posição após cruzar o limite da bandeja");
    expect.soft(await pin.getAttribute("aria-expanded")).toBe("false");
    await page.keyboard.press("Delete");
    await settle(page);
    expect(await current(page)).toEqual(project);
  }
  const grip = panel.getByRole("button", {name:"Mover paleta"});
  await grip.press("ArrowRight");
  await page.setViewportSize({width:360, height:800});
  await settle(page);
  await focus(pin, "Posição quando o controle de arraste desaparece");
  await page.keyboard.press("Backspace");
  await settle(page);
  expect(await current(page)).toEqual(project);
}), 20000);

test("SM-11 · a bandeja recebe o foco de posição da segunda paleta", () => scene(async page => {
  const {project, panel} = await selected(page);
  await button(page, "Abrir segunda paleta").click();
  const second = page.locator('[data-palette="secondary"]');
  const pin = second.getByRole("button", {name:"Posição da paleta"});
  await pin.click();
  await page.keyboard.press("Tab");
  await page.setViewportSize({width:768, height:960});
  await second.waitFor({ state:"hidden" });
  await settle(page);
  await focus(panel.getByRole("button", {name:"Posição da paleta"}), "Alfinete da bandeja");
  await page.keyboard.press("Delete");
  await page.setViewportSize({width:1440, height:960});
  await second.waitFor({ state:"visible" });
  expect(await pin.getAttribute("aria-expanded")).toBe("false");
  expect(await current(page)).toEqual(project);
}), 20000);
