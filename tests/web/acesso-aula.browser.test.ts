import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import type { Page } from "playwright-core";
import { expect, test } from "vitest";
import { createScore, writeAt } from "../../src/web/music";
import { button, check, current, dialog, enter, focus, scene, tab } from "./accessible";
import { openStored } from "./stored-project";

async function proof(page:Page, sheet=false) {
  const panel=dialog(page,"Exportar");
  const print=panel.getByRole("region",{name:"Impressão",exact:true});
  expect(await print.innerText()).toContain("A4");
  await enter(page,button(page,"Ver prova"));
  const region=panel.getByRole("region",{name:"Prova de impressão"});
  await tab(page,region);
  expect(await region.locator(".paper").count()).toBe(1);
  if (sheet) expect(await region.locator(".exercise-number").allTextContents()).toEqual(["1.","2.","3.","4."]);
  await tab(page,button(page,/^Baixar PDF,/));
}

for (const [width,height] of [[512,384],[384,512]] as const) {
  test("SM-57 · aula e entrega de quatro exercícios em PDF pelo teclado em "+width+" × "+height,()=>scene(async page=>{
    await page.setViewportSize({width,height});
    await enter(page,button(page,"Nova partitura"));
    const form=dialog(page,"Nova partitura");
    await tab(page,form.getByRole("textbox",{name:"Título"}));
    await page.keyboard.type("Quatro leituras");
    const instrument=form.getByRole("combobox",{name:"Instrumento"});
    await tab(page,instrument);
    await page.keyboard.press("Home");
    expect(await instrument.inputValue()).toBe("duet");
    const sheet=form.getByRole("checkbox",{name:"Folha de exercícios"});
    await tab(page,sheet);
    await page.keyboard.press("Space");
    expect(await sheet.isChecked()).toBe(true);
    await enter(page,button(page,"Criar partitura"));
    await form.waitFor({state:"hidden"});
    expect((await current(page)).layouts.blocks).toHaveLength(4);

    const exporting=button(page,"Exportar");
    await enter(page,exporting);
    const scope=page.getByRole("combobox",{name:"Exercício da exportação"});
    await tab(page,scope);
    expect(await scope.inputValue()).toBe("-1");
    await proof(page,true);
    await check(page,"aula-"+width);
    const [download]=await Promise.all([page.waitForEvent("download",{timeout:25000}),page.keyboard.press("Enter")]);
    const pdf=await PDFDocument.load(await readFile(await download.path()));
    expect(pdf.getPageCount()).toBe(1);
    expect(pdf.getTitle()).toContain("Quatro leituras");
    expect(pdf.getPage(0).getWidth()).toBeCloseTo(595,0);
    expect(pdf.getPage(0).getHeight()).toBeCloseTo(842,0);
    await dialog(page,"Exportar").waitFor({state:"hidden"});
    await focus(exporting,"Volta depois do PDF da folha");
  }),45000);

  test("SM-57 · adaptar o clarinete, revisar a cifra e conferir a parte pelo teclado em "+width+" × "+height,()=>scene(async page=>{
    await page.setViewportSize({width,height});
    const p=createScore("Prova de leitura",["flute","clarinet"],2);
    const part=p.score.parts[1]!;
    const voice=part.measures[0]!.voices[0]!;
    const id=writeAt(voice,[0,1],[1,4],60);
    const note=voice.events[0]!;
    if (note.kind!=="note") throw new Error("Falta a nota da prova.");
    note.chord="C/G";
    await openStored(page,p);
    await page.locator('.staff svg [data-event-id="'+id+'"]').first().waitFor();
    const view=page.getByRole("combobox",{name:"Vista da partitura"});
    await tab(page,view);
    await page.keyboard.press("End");
    expect(await view.inputValue()).toBe(part.id);
    await enter(page,button(page,"Altura escrita"));
    await enter(page,button(page,"Som real"));
    expect(await current(page)).toEqual(p);

    await page.keyboard.press("Control+k");
    const query=page.getByRole("searchbox",{name:"Pesquisar símbolo"});
    await query.waitFor();
    await focus(query,"Atalho da busca");
    await page.keyboard.type("Transpor");
    await page.keyboard.press("Enter");
    const panel=dialog(page,"Transpor");
    const scope=panel.getByRole("combobox",{name:"Escopo"});
    await tab(page,scope);
    await page.keyboard.press("End");
    expect(await scope.inputValue()).toBe("part");
    const preview=panel.getByRole("region",{name:"Prévia da transposição"});
    expect(await preview.innerText()).toContain("C/G → D/A");
    expect(await preview.innerText()).toContain("MIDI 60 → 62");
    expect(await current(page)).toEqual(p);
    await check(page,"adaptar-"+width);
    await enter(page,button(page,"Confirmar"));
    await panel.waitFor({state:"hidden"});
    const after=await current(page);
    expect(after.score.revision).toBe(p.score.revision+1);
    expect(after.score.parts[0]).toEqual(p.score.parts[0]);
    expect(after.score.parts[1]!.measures[0]!.voices[0]!.events[0]).toMatchObject({midi:62,chord:"D/A"});

    const exporting=button(page,"Exportar");
    await enter(page,exporting);
    const partScope=page.getByRole("combobox",{name:"Escopo da exportação"});
    await tab(page,partScope);
    expect(await partScope.inputValue()).toBe(part.id);
    await proof(page);
    await page.keyboard.press("Escape");
    await dialog(page,"Exportar").waitFor({state:"hidden"});
    await focus(exporting,"Volta depois da prova da parte");
  }),45000);
}

test("SM-57 · escrever, ouvir e desfazer sem cortar o acesso à conta com o transporte aberto",()=>scene(async page=>{
  await page.setViewportSize({width:512,height:384});
  const eighth=button(page,"Colcheia");
  await enter(page,eighth);
  expect(await eighth.getAttribute("aria-pressed")).toBe("true");
  await page.keyboard.press("d");
  const pitch=dialog(page,"Inserir nota");
  await pitch.waitFor();
  await page.keyboard.press("Enter");
  await pitch.waitFor({state:"hidden"});
  const before=await current(page);
  await tab(page,page.getByRole("tab",{name:"Notas",exact:true}));
  await page.keyboard.press("ArrowRight");
  const accent=button(page,"Acento");
  await enter(page,accent);
  expect(await accent.getAttribute("aria-pressed")).toBe("true");
  await check(page,"escrever-512");
  await enter(page,button(page,"Reproduzir"));
  await button(page,"Pausar").waitFor();
  await page.keyboard.press("Enter");
  await button(page,"Continuar").waitFor();
  const account=button(page,/^Conta e sincronização/);
  for (const [width,height] of [[512,384],[384,512],[800,360],[480,320]] as const) {
    await page.setViewportSize({width,height});
    const targets=await account.evaluate(el=>[...el.closest("header")!.querySelectorAll("button")]
      .filter(b=>b.offsetWidth>0).map(b=>{
        const rect=b.getBoundingClientRect();
        return {name:b.getAttribute("aria-label"),ok:rect.left>=0 && rect.right<=innerWidth &&
          Math.min(rect.width,rect.height)>=44};
      }));
    expect.soft(targets.filter(r=>!r.ok),"Transporte em "+width+" × "+height).toEqual([]);
  }
  await enter(page,button(page,"Parar"));
  await focus(button(page,"Reproduzir"),"Volta do transporte");
  await page.keyboard.press("Control+z");
  expect(await accent.getAttribute("aria-pressed")).toBe("false");
  expect(await current(page)).toEqual(before);
}),45000);
