import { mkdir } from "node:fs/promises";
import type { Locator, Page } from "playwright-core";
import { expect, test } from "vitest";
import { createScore,writeAt } from "../../src/web/music";
import { button, check, current, scene } from "./accessible";
import { openStored, reloadStored } from "./stored-project";

const area = async(locator:Locator) => {
  const b=await locator.boundingBox();
  if(!b) throw new Error("Controle fora da tela");
  return {...b,centerX:b.x+b.width/2,centerY:b.y+b.height/2};
};
const primary=(page:Page)=> page.locator('[data-palette="primary"]');
const secondary=(page:Page)=> page.locator('[data-palette="secondary"]');

async function setup(page:Page,width:number) {
  await page.setViewportSize({width,height:928});
  const p=createScore("Paletas de escrita","flute",2);
  const id=writeAt(p.score.parts[0]!.measures[0]!.voices[0]!,[0,1],[1,4],65);
  await openStored(page,p);
  const note=page.locator('[data-event-id="'+id+'"]').first();
  await note.click();
  const position=primary(page).getByRole("button",{name:"Posição da paleta"});
  const grip=primary(page).getByRole("button",{name:"Mover paleta"});
  return {p,note,position,grip};
}

test("SM-11 · ponteiro, Esc, botões e teclado encaixam nas duas bordas sem tocar na música",()=>scene(async page=>{
  const {p,grip,position}=await setup(page,1440);
  const first=primary(page);
  const side=()=>first.getAttribute("data-side");
  async function moveLeftEdge(x:number) {
    const b=await area(grip);
    const start=await area(first);
    await page.mouse.move(b.centerX,b.centerY);
    await page.mouse.down();
    await page.mouse.move(b.centerX+x-start.x,b.centerY,{steps:6});
  }
  await moveLeftEdge(1440-(await area(first)).width-20);
  expect(await first.getAttribute("data-snap")).toBe("right");
  await page.keyboard.press("Escape");
  await page.mouse.up();
  expect(await side()).toBe("left");
  await moveLeftEdge(1440-(await area(first)).width-20);
  await page.mouse.up();
  expect(await side()).toBe("right");
  await moveLeftEdge(22);
  await page.mouse.up();
  expect(await side()).toBe("left");
  await position.click();
  await button(page,"Fixar à direita").click();
  expect(await side()).toBe("right");
  await grip.focus();
  await page.keyboard.press("Shift+ArrowLeft");
  expect(await first.getAttribute("data-moving")).toBe("true");
  await page.keyboard.press("Escape");
  expect(await side()).toBe("right");
  expect(await first.getAttribute("data-moving")).toBe("false");
  await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("Enter");
  expect(await side()).toBe("free");
  await position.click();
  await button(page,"Fixar à esquerda").click();
  expect(await side()).toBe("left");
  expect(await current(page)).toEqual(p);
}),45000);

test("SM-11 · a posição da tela larga volta sem tapar o primeiro evento ao mudar a largura",()=>scene(async page=>{
  const {p,position,note}=await setup(page,1440);
  await position.click();
  await button(page,"Fixar à direita").click();
  await reloadStored(page,p.score.id);
  expect(await primary(page).getAttribute("data-side")).toBe("right");
  await page.setViewportSize({width:1024,height:900});
  await page.waitForFunction(()=>innerWidth===1024);
  await primary(page).getByRole("tab",{name:"Notas"}).focus();
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  expect(await primary(page).getAttribute("data-side"),"A largura compacta usa a própria posição").toBe("left");
  await button(page,"Abrir segunda paleta").click();
  const secondaryPosition=secondary(page).getByRole("button",{name:"Posição da paleta"});
  await secondaryPosition.click();
  await secondary(page).getByRole("button",{name:"Fixar à esquerda"}).click();
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  const noteBox=await area(note);
  const topmost=await page.evaluate(([x,y])=>document.elementFromPoint(x!,y!)?.closest("[data-palette]")?.getAttribute("data-palette")??null,[noteBox.centerX,noteBox.centerY]);
  expect(topmost,"Ao encaixar as duas paletas a nota deve continuar visível").toBeNull();
  await page.setViewportSize({width:1440,height:940});
  await page.waitForFunction(()=>document.querySelector('[data-palette="primary"]')?.getAttribute('data-side')==="right");
  await position.click();
  await button(page,"Restaurar espaço de trabalho").click();
  expect(await primary(page).getAttribute("data-side")).toBe("left");
  expect(await secondary(page).getAttribute("data-side")).toBe("right");
  expect(await current(page)).toEqual(p);
}),47000);

test("SM-12 · redimensionar com foco na paleta adicional recupera a aba, a busca e o cursor",()=>scene(async page=>{
  const {p,note}=await setup(page,1024);
  await button(page,"Abrir segunda paleta").click();
  const text=secondary(page).getByRole("tab",{name:"Texto",exact:true});
  await text.click();
  await text.focus();
  await page.setViewportSize({width:360,height:800});
  await secondary(page).waitFor({state:"hidden"});
  const focused=()=>page.evaluate(()=>document.activeElement?.textContent?.trim());
  expect(await focused(),"A bandeja precisa acolher o foco da segunda paleta").toBe("Texto");
  expect(await primary(page).getByRole("tab",{name:"Texto",exact:true}).getAttribute("aria-selected")).toBe("true");
  const position=primary(page).getByRole("button",{name:"Posição da paleta"});
  await position.tap();
  await button(page,"Mais espaço para a pauta").tap();
  const workspace=await area(page.locator(".workspace"));
  const point=await area(note);
  expect(point.centerY).toBeGreaterThan(workspace.y);
  expect(point.centerY).toBeLessThan(workspace.y+workspace.height);
  for (const item of await primary(page).getByRole("tab").all()) {
    const cell=await area(item);
    expect(Math.min(cell.width,cell.height)).toBeGreaterThanOrEqual(44);
    expect(cell.x,"A aba não pode começar antes da bandeja").toBeGreaterThanOrEqual(0);
    expect(cell.x+cell.width,"As oito abas devem estar inteiras no celular em retrato").toBeLessThanOrEqual(360);
  }
  await check(page,"bandeja-compacta");
  await mkdir("build/qa",{recursive:true});
  await page.screenshot({path:"build/qa/bandeja-360.png",scale:"css"});
  await primary(page).getByRole("button",{name:"Buscar símbolos"}).tap();
  const field=primary(page).getByRole("searchbox");
  await field.fill("fermata");
  for(const width of [768,1024,1440]) {
    await page.setViewportSize({width,height:950});
    expect(await field.inputValue()).toBe("fermata");
    expect(await field.evaluate(el=>el===document.activeElement)).toBe(true);
  }
  await secondary(page).waitFor();
  expect(await text.getAttribute("aria-selected")).toBe("true");
  await page.screenshot({path:"build/qa/duas-paletas-1440.png",scale:"css"});
  expect(await current(page)).toEqual(p);
},true),60000);

test("SM-12 · trocar bandeja acima ou abaixo com uma mão conserva a colcheia pontuada",()=>scene(async page=>{
  const project=createScore("Mão livre","flute",1);
  await openStored(page,project);
  const panel=primary(page);
  await panel.locator('[data-command="duration-8"]').tap();
  await panel.locator('[data-command="dots-1"]').tap();
  const active=async()=>{
    for (const tool of ["duration-8","dots-1"])
      expect(await panel.locator('[data-command="'+tool+'"]').getAttribute("aria-pressed")).toBe("true");
    expect(await current(page)).toEqual(project);
  };
  const position=panel.getByRole("button",{name:"Posição da paleta"});
  await position.tap();
  const above=button(page,"Acima da pauta");
  expect(await above.count(),"Oferecer a disposição para as duas mãos").toBe(1);
  await above.tap();
  await active();
  const paper=await area(page.locator(".workspace"));
  const top=await area(panel);
  expect(top.y).toBeGreaterThanOrEqual((await area(page.locator(".topbar"))).height-1);
  expect(top.y+top.height).toBeLessThanOrEqual(paper.y+1);
  expect(await position.evaluate(el=>el===document.activeElement)).toBe(true);
  await check(page,"bandeja-acima");
  await mkdir("build/qa",{recursive:true});
  await page.screenshot({path:"build/qa/bandeja-acima-360.png",scale:"css"});
  await button(page,"Fechar paleta").tap();
  await button(page,"Escrita").tap();
  await active();
  await position.tap();
  await button(page,"Abaixo da pauta").tap();
  const middle=await area(page.locator(".workspace"));
  expect((await area(panel)).y).toBeGreaterThanOrEqual(middle.y+middle.height);
  await active();
  await position.tap();
  await button(page,"Acima da pauta").tap();
  await position.tap();
  await button(page,"Restaurar espaço de trabalho").tap();
  expect((await area(panel)).y).toBeGreaterThanOrEqual(middle.y+middle.height);
  await active();
},true),50000);

test("SM-12 · figuras do dueto cabem na bandeja sem rolar para escolher a primeira nota", () => scene(async page => {
  const p = createScore("Dueto de leitura", ["flute", "clarinet"], 2);
  await openStored(page, p);
  const panel = primary(page);
  const content = panel.locator(".pa-content");
  const tools = panel.locator('[data-group="Duração"] .pa-tool');
  await tools.first().waitFor();
  await mkdir("build/qa", { recursive: true });

  async function visible(control: Locator) {
    const box = await area(control);
    const viewport = await area(content);
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    expect(box.y).toBeGreaterThanOrEqual(viewport.y - 1);
    expect(box.y + box.height, "A figura inteira deve ficar na faixa visível").toBeLessThanOrEqual(viewport.y + viewport.height + 1);
    expect(await control.evaluate(el => {
      const box = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
    })).toBe(true);
  }

  for (const [width, height] of [[360,800], [320,720], [360,680], [390,844], [360,800]] as const) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready.then(() =>
      new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))));
    if (width === 360 && height === 800)
      await page.screenshot({ path: "build/qa/dueto-figuras-360.png", scale: "css" });
    expect(await content.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    expect(await content.evaluate(el => el.scrollTop)).toBe(0);
    expect(await panel.getByRole("tab").count()).toBe(8);
    expect(await tools.count()).toBe(9);
    await visible(panel.locator('[data-command="mode-note"]'));
    await visible(panel.locator('[data-command="mode-rest"]'));
    for (const tool of (await tools.all()).slice(0, height >= 800 ? 9 : 5)) await visible(tool);
  }
  await panel.locator('[data-command="mode-rest"]').tap();
  await panel.locator('[data-command="duration-8"]').tap();
  expect(await panel.locator('[data-command="duration-8"]').getAttribute("aria-pressed")).toBe("true");
  expect(await panel.locator('[data-command="mode-rest"]').getAttribute("aria-pressed")).toBe("true");
  const pin = panel.getByRole("button", { name: "Posição da paleta" });
  const height = (await area(page.locator(".workspace"))).height;
  await pin.tap();
  await button(page, "Mais espaço para a pauta").tap();
  expect((await area(page.locator(".workspace"))).height, "O modo compacto precisa liberar espaço para a pauta").toBeGreaterThan(height);
  await visible(panel.locator('[data-command="duration-8"]'));
  await pin.tap();
  await button(page, "Mais espaço para os símbolos").tap();
  expect((await area(page.locator(".workspace"))).height).toBeCloseTo(height, 0);
  await panel.locator('[data-command="duration-8"]').focus();
  const star = panel.locator(".pa-detail .pa-star");
  await star.tap();
  await panel.getByRole("tab", { name: "Favoritos" }).tap();
  expect(await panel.locator('[data-command="duration-8"]').count()).toBe(1);
  await panel.getByRole("tab", { name: "Notas", exact: true }).tap();
  await visible(panel.locator('[data-command="duration-8"]'));
  await check(page, "figuras-do-dueto");
  expect(await current(page)).toEqual(p);
}, true), 45000);

test("SM-57 · a estrela de favoritos preserva o foco na troca de largura", () => scene(async page => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const panel = primary(page);
  const star = panel.locator(".pa-detail .pa-star");
  await panel.locator('[data-command="duration-8"]').focus();
  await star.focus();
  await page.keyboard.press("Enter");
  expect(await star.getAttribute("aria-label")).toContain("Remover dos favoritos · Colcheia");
  for (const width of [768, 1024, 360, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    expect(await star.evaluate(el => el === document.activeElement), "Foco da estrela em " + width).toBe(true);
    expect(await star.getAttribute("aria-pressed")).toBe("true");
  }
}, true), 30000);

test("SM-57 · Alt + Enter guarda a figura focada sem aplicar e devolve o foco ao remover", () => scene(async page => {
  const p = createScore("Atalhos de escrita", ["flute", "clarinet"], 2);
  await openStored(page, p);
  const panel = primary(page);
  const eighth = panel.locator('[data-command="duration-8"]');
  const favorites = panel.getByRole("tab", { name: "Favoritos" });
  await eighth.focus();
  await page.keyboard.press("Alt+Enter");
  expect(await panel.locator(".pa-detail .pa-star").getAttribute("aria-pressed")).toBe("true");
  expect(await eighth.getAttribute("aria-pressed")).toBe("false");
  expect(await eighth.evaluate(el => el === document.activeElement)).toBe(true);
  await page.keyboard.press("Alt+8");
  await eighth.focus();
  await page.keyboard.press("Alt+Enter");
  expect(await favorites.evaluate(el => el === document.activeElement)).toBe(true);
  expect(await panel.locator(".pa-empty").count()).toBe(1);
  expect(await current(page)).toEqual(p);
}, true), 30000);

test("SM-57 · girar o telefone mantém a estrela e o foco no símbolo de escrita", () => scene(async page => {
  const panel = primary(page);
  const star = panel.locator(".pa-detail .pa-star");
  const eighth = panel.locator('[data-command="duration-8"]');
  const original = createScore("Rotação da paleta", ["flute", "clarinet"], 2);
  await openStored(page, original);
  await eighth.focus();
  await star.focus();
  const turns = [[800,360], [480,320], [512,384], [720,540], [360,800]] as const;
  for (const [width, height] of turns) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    expect.soft(await star.evaluate(el => el === document.activeElement), "Foco em " + width).toBe(true);
    expect.soft(await star.isVisible(), "Estrela em " + width).toBe(true);
    if (!(await star.isVisible())) continue;
    for (const control of [star, ...await panel.locator(".pa-header button:visible").all()]) {
      const { width: w, height: h } = await area(control);
      expect(Math.min(w, h)).toBeGreaterThanOrEqual(44);
      expect(await control.evaluate(el => {
        const b = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(b.x + b.width/2, b.y + b.height/2));
      })).toBe(true);
    }
    expect(await star.getAttribute("aria-label")).toContain("Colcheia");
    if (width === 800) await star.tap();
    expect(await star.getAttribute("aria-pressed")).toBe("true");
  }
  expect(await current(page)).toEqual(original);
}, true), 30000);

test("SM-12 · a escrita em paisagem oferece nove figuras sem rolar a partir de 568 px", () => scene(async page => {
  const p = createScore("Escrita em paisagem", ["flute", "clarinet"], 2);
  await openStored(page, p);
  const panel = primary(page);
  const content = panel.locator(".pa-content");
  const group = panel.locator('[data-group="Duração"] .pa-tool');
  for (const [width, height] of [[568,320], [640,360], [720,540], [800,360]] as const) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready.then(() =>
      new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))));
    const viewport = await area(content);
    expect(await content.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    expect(await group.count()).toBe(9);
    const top = (await area(panel.locator('[data-command="mode-note"]'))).y;
    for (const control of [...await panel.locator('[data-group="Entrada"] .pa-tool').all(), ...await group.all()]) {
      const cell = await area(control);
      expect(Math.min(cell.height, cell.width)).toBeGreaterThanOrEqual(44);
      expect(cell.y).toBeCloseTo(top, 0);
      expect(cell.y).toBeGreaterThanOrEqual(viewport.y);
      expect(cell.y + cell.height, "Todas as durações visíveis em " + width).toBeLessThanOrEqual(viewport.y + viewport.height);
    }
    expect(await content.evaluate(el => el.scrollTop)).toBe(0);
  }
  await panel.getByRole("button", {name:"Posição da paleta"}).tap();
  await button(page, "Mais espaço para a pauta").tap();
  const last = group.last();
  for (const [width, height] of [[800,360], [568,320]] as const) {
    await page.setViewportSize({ width, height });
    const small = await area(content);
    const figure = await area(last);
    expect(figure.y + figure.height).toBeLessThanOrEqual(small.y + small.height);
  }
  await panel.locator('[data-command="mode-rest"]').tap();
  await last.tap();
  expect(await last.getAttribute("aria-pressed")).toBe("true");
  await panel.getByRole("button", {name:"Buscar símbolos"}).tap();
  const input = panel.getByRole("searchbox");
  await input.fill("fermata");
  for (const [width, height] of [[360,800], [568,320]] as const) {
    await page.setViewportSize({ width, height });
    expect(await input.inputValue()).toBe("fermata");
    expect(await input.evaluate(el => el === document.activeElement)).toBe(true);
    expect(await panel.locator(".pa-detail").count()).toBe(0);
  }
  await page.keyboard.press("Escape");
  expect(await last.getAttribute("aria-pressed")).toBe("true");
  expect(await current(page)).toEqual(p);
}, true), 30000);
