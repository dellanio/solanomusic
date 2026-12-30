import { mkdir } from "node:fs/promises";
import type { Locator, Page } from "playwright-core";
import { expect, test } from "vitest";
import { openStored } from "./stored-project";
import { createScore, writeAt } from "../../src/web/music";
import { commands } from "../../src/web/catalog";
import { button, current, focus, scene } from "./accessible";

async function settle(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done())));
  });
}

async function checkRow(control: Locator) {
  await focus(control, "Resultado selecionado");
  const hidden = await control.evaluate(el => {
    const box = el.getBoundingClientRect();
    const list = el.closest(".pa-content")!.getBoundingClientRect();
    return Math.max(0, list.top - box.top, box.bottom - list.bottom);
  });
  expect.soft(hidden, "O contorno do resultado deve caber na área da lista").toBeLessThanOrEqual(1);
}

// As linhas desta lista usam somente fundos sólidos, sem opacidade de grupo.
// Um tratamento visual novo precisa de revisão antes de reutilizar a medida.
async function searchContrast(panel: Locator) {
  const pairs = await panel.locator(".pa-result .pa-tool").evaluateAll(controls => {
    const combinations = new Set<string>();
    for (const control of controls) {
      for (const node of control.querySelectorAll(".pa-description, .pa-scope, .pa-text, .pa-symbol text, kbd")) {
        const style = getComputedStyle(node);
        const ink = node.tagName === "text" ? style.fill : style.color;
        for (let parent: Element | null = node; parent; parent = parent.parentElement) {
          const surface = getComputedStyle(parent);
          if (surface.opacity !== "1" || surface.backgroundImage !== "none") throw Error("Rever a superfície da busca");
          if (surface.backgroundColor === "rgba(0, 0, 0, 0)") continue;
          combinations.add(ink + "/" + surface.backgroundColor);
          break;
        }
      }
    }
    return [...combinations];
  });
  expect(pairs.length).toBeGreaterThan(0);
  function light(color: string) {
    const match = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(color);
    if (!match) throw Error("Cor sem medição de contraste: " + color);
    const [r, g, b] = match.slice(1).map(value => {
      const c = Number(value) / 255;
      return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
    });
    return .2126 * r! + .7152 * g! + .0722 * b!;
  }
  for (const pair of pairs) {
    const [a, b] = pair.split("/").map(light);
    const ratio = (Math.max(a!, b!) + .05) / (Math.min(a!, b!) + .05);
    expect(ratio, pair).toBeGreaterThanOrEqual(4.5);
  }
}

test("SM-57 · a busca apresenta os símbolos e os nomes completos do catálogo", () => scene(async page => {
  await page.setViewportSize({width:1440,height:960});
  await page.reload();
  await page.locator(".staff svg").first().waitFor();
  const panel = page.locator('[data-palette="primary"]');
  await page.keyboard.press("Control+k");
  await panel.getByRole("searchbox").waitFor();
  for (const [width, height] of [[1440,960],[1024,768],[768,1024],[360,800],[512,384],[480,320]] as const) {
    await page.setViewportSize({width, height});
    await settle(page);
    await searchContrast(panel);
    const report = await panel.locator(".pa-result .pa-tool").evaluateAll(controls => {
      const broken: string[] = [], duplicate: string[] = [], overflow: string[] = [];
      for (const el of controls) {
        const id = el.getAttribute("data-command")!;
        const glyph = el.querySelector(".pa-text");
        if (glyph) {
          const text = document.createRange();
          text.selectNodeContents(glyph);
          if (text.getClientRects().length > 1) broken.push(id);
          if (glyph.textContent?.toLowerCase() === el.querySelector(".pa-description")?.firstChild?.textContent?.trim().toLowerCase()) duplicate.push(id);
        }
        if (el.scrollWidth > el.clientWidth + 1) overflow.push(id);
      }
      return {ids: controls.map(el => el.getAttribute("data-command")), broken, duplicate, overflow};
    });
    expect(report.ids).toEqual(commands.map(c => c.id));
    expect.soft(report.broken, "Palavras partidas em " + width).toEqual([]);
    expect.soft(report.duplicate, "Nome repetido em " + width).toEqual([]);
    expect.soft(report.overflow, "Resultado cortado em " + width).toEqual([]);
    if (width === 1440 || width === 360) {
      const field = panel.getByRole("searchbox");
      await field.fill("andamento");
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowRight");
      await settle(page);
      await focus(panel.locator(".pa-result .pa-star").first(), "Estrela do primeiro resultado");
      await mkdir("build/qa", {recursive:true});
      await page.screenshot({path:"build/qa/busca-legivel-" + width + ".png",scale:"css"});
      await page.keyboard.press("ArrowUp");
      await field.fill("");
    }
  }
  expect(await panel.locator('[data-command="toCoda"] .pa-text').textContent()).toBe("al Coda");
  expect(await panel.locator('[data-command="duration-4"] .pa-symbol').count()).toBe(1);
}), 30000);

test("SM-57 · a bandeja curta mostra o foco inteiro na busca e nos favoritos", () => scene(async page => {
  await page.setViewportSize({width:568, height:320});
  const original = createScore("Ensaio da busca", "flute", 2);
  await openStored(page, original);
  const panel = page.locator('[data-palette="primary"]');
  await panel.getByRole("button", {name:"Posição da paleta"}).click();
  await button(page, "Mais espaço para a pauta").click();
  await settle(page);
  const space = await page.locator(".workspace").boundingBox();
  await page.keyboard.press("Control+k");
  const input = panel.getByRole("searchbox");
  await input.waitFor();
  await settle(page);
  await focus(input, "Campo da busca");
  await page.keyboard.press("ArrowDown");
  await checkRow(panel.locator('[data-command="mode-note"]'));
  await page.keyboard.press("ArrowUp");
  await input.fill("adagio");
  await page.keyboard.press("ArrowDown");
  await settle(page);
  const adagio = panel.getByRole("button", {name:/^Adagio /});
  await checkRow(adagio);
  expect(await page.locator(".workspace").boundingBox()).toEqual(space);
  await mkdir("build/qa", {recursive:true});
  await page.screenshot({path:"build/qa/busca-compacta-568.png",scale:"css"});
  await page.keyboard.press("Alt+Enter");
  await page.keyboard.press("Escape");
  await panel.getByRole("tab",{name:"Favoritos"}).click();
  await adagio.waitFor();
  await page.keyboard.press("Tab");
  await settle(page);
  await checkRow(adagio);
  expect(await current(page)).toEqual(original);
}), 20000);

test("SM-57 · setas na coluna de favoritos não voltam ao primeiro comando", () => scene(async page => {
  const panel = page.locator('[data-palette="primary"]');
  await page.keyboard.press("Control+k");
  const input = panel.getByRole("searchbox");
  await input.waitFor();
  const stars = panel.locator(".pa-result .pa-star");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Tab");
  await focus(stars.nth(1), "Estrela do segundo comando");
  await page.keyboard.press("ArrowDown");
  await focus(stars.nth(2), "Estrela do terceiro comando");
  await page.keyboard.press("ArrowUp");
  await focus(stars.nth(1), "Retorno à segunda estrela");
  await page.keyboard.press("ArrowUp");
  await focus(stars.first(), "Primeira estrela");
  await page.keyboard.press("ArrowUp");
  await focus(input, "Volta ao campo de pesquisa");
}), 15000);

test("SM-14 · corrigir a busca a partir de um resultado não apaga notas", () => scene(async page => {
  const project = createScore("Teste de seleção", "flute", 2);
  const voice = project.score.parts[0]!.measures[0]!.voices[0]!;
  const note = writeAt(voice,[0,1],[1,4],65);
  await openStored(page, project);
  await button(page, "Selecionar").click();
  await page.locator('[data-event-id="' + note + '"]').first().click();
  await page.keyboard.press("Control+k");
  const panel = page.locator('[data-palette="primary"]');
  const input = panel.getByRole("searchbox");
  await input.fill("adagio");
  const result = panel.getByRole("button",{name:/^Adagio /});
  const star = panel.locator(".pa-result .pa-star");
  for (const key of ["Delete","Backspace"]) {
    await input.press("ArrowDown");
    await focus(result, "Resultado antes da correção");
    await page.keyboard.press(key);
    await settle(page);
    expect.soft(await current(page)).toEqual(project);
    await focus(input, "Corrigir o termo sem afetar a seleção");
    expect.soft(await input.inputValue()).toBe("adagio");
  }
  await input.press("ArrowDown");
  await page.keyboard.press("ArrowRight");
  await focus(star, "Ir à estrela da mesma linha");
  await page.keyboard.press("ArrowLeft");
  await focus(result, "Voltar ao comando da mesma linha");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Delete");
  await settle(page);
  expect(await current(page)).not.toEqual(project);
}), 20000);

for (const [width, height] of [[360,800], [1440,960]] as const) {
  test("SM-57 · a posição não encobre a busca ao devolver o foco em " + width + " px", () => scene(async page => {
    await page.setViewportSize({width, height});
    const panel = page.locator('[data-palette="primary"]');
    await page.keyboard.press("Control+k");
    const input = panel.getByRole("searchbox");
    await input.fill("adagio");
    const pin = panel.getByRole("button", {name:"Posição da paleta"});
    await pin.click();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Delete");
    await settle(page);
    await focus(input, "Pesquisar acima do menu de posição");
    expect(await pin.getAttribute("aria-expanded")).toBe("false");
    await page.keyboard.press("Backspace");
    expect(await input.inputValue()).toBe("adagi");
  }), 15000);
}

test("SM-14 · retomar a digitação em resultados ou estrelas não escreve um acorde", () => scene(async page => {
  const project = createScore("Ensaio de digitação", "flute", 2);
  const voice = project.score.parts[0]!.measures[0]!.voices[0]!;
  const note = writeAt(voice, [0,1], [1,4], 65);
  await openStored(page, project);
  await button(page, "Selecionar").click();
  await page.locator('[data-event-id="' + note + '"]').first().click();
  await page.keyboard.press("Control+k");
  const panel = page.locator('[data-palette="primary"]');
  const input = panel.getByRole("searchbox");
  await input.fill("ad");
  await input.press("ArrowDown");
  await page.keyboard.press("Shift+A");
  await settle(page);
  expect.soft(await current(page)).toEqual(project);
  expect.soft(await input.inputValue()).toBe("adA");
  await focus(input, "Completar a busca a partir do comando");
  await input.press("ArrowDown");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("g");
  await settle(page);
  expect(await page.getByRole("dialog").count()).toBe(0);
  await focus(input, "Completar a busca a partir da estrela");
  expect(await input.inputValue()).toBe("adAg");
  await page.keyboard.type("io");
  expect(await input.inputValue()).toBe("adAgio");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Space");
  expect(await panel.locator(".pa-result .pa-star").getAttribute("aria-pressed")).toBe("true");
  expect(await current(page)).toEqual(project);
}), 20000);
