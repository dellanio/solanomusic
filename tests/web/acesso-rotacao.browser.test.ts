import { mkdir, readFile, writeFile } from "node:fs/promises";
import type { Locator, Page } from "playwright-core";
import { expect, test } from "vitest";
import { button, check, current, dialog, duet, enter, focus, scene, tab } from "./accessible";

const out="build/qa/acesso-rotacao-";
const midi={name:"pulso.mid",mimeType:"audio/midi",buffer:Buffer.from([
  77,84,104,100,0,0,0,6,0,0,0,1,0,96,77,84,114,107,0,0,0,12,
  0,0x90,60,77,32,0x80,60,0,0,0xff,47,0,
])};
async function settle(page:Page) {
  await page.evaluate(async()=>{
    await document.fonts.ready;
    await new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
  });
}

async function cursor(page:Page) {
  return page.locator(".workspace").evaluate(area=>{
    const bounds=area.getBoundingClientRect();
    const line=area.querySelector(".staff-selection line");
    if (!line) throw new Error("O cursor da partitura não foi desenhado.");
    const mark=line.getBoundingClientRect();
    const target=document.elementFromPoint(mark.left+mark.width/2,mark.top+mark.height/2);
    return {
      visible:area.contains(target) && mark.top>=bounds.top && mark.bottom<=bounds.bottom,
      available:Math.round(bounds.height),mark:Math.round(mark.height),
      overflow:document.documentElement.scrollWidth-innerWidth,
    };
  });
}

async function size(control:Locator) {
  const box=await control.boundingBox();
  if (!box) throw new Error("Controle oculto. "+control);
  return Math.min(box.width,box.height);
}

test("SM-57 · abrir e girar conserva o cursor, o anúncio, o transporte e os alvos de toque",()=>scene(async page=>{
  await mkdir("build/qa",{recursive:true});
  const measurements=[];
  for (const [width,height] of [[360,800],[800,360],[512,384],[384,512],[480,320],[568,320],[640,360],[720,540],[768,1024],[1024,768],[1440,1080]] as const) {
    await page.setViewportSize({width,height});
    await settle(page);
    const geometry=await cursor(page);
    if (width===360) {
      const toggle=button(page,"Altura escrita");
      const inView=await toggle.evaluate(el=>{
        const box=el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2));
      });
      expect.soft(inView,"O primeiro ajuste de posição deve preservar o controle da altura").toBe(true);
    }
    expect.soft(geometry.visible,"Cursor em "+width+" × "+height).toBe(true);
    expect.soft(geometry.overflow,"Rolagem da janela em "+width).toBe(0);
    expect.soft(await page.getByRole("status").filter({hasText:/Clarinete.*Compasso 2.*Tempo 3.*Voz 1/i}).count(),
      "Anúncio de posição em "+width).toBe(1);
    const names=["Desfazer","Voltar ao início",/^Ir para compasso e tempo/,"Semínima","Colcheia","Semifusa"];
    const sides=[];
    for (const name of names) {
      const control=button(page,name);
      const side=await control.isVisible()?await size(control):0;
      expect.soft(side,name+" em "+width).toBeGreaterThanOrEqual(44);
      sides.push(side);
    }
    measurements.push({width,height,...geometry,minimum:Math.min(...sides)});
    if ([360,800,512,384,720,1024].includes(width))
      await page.screenshot({path:out+width+".png",scale:"css"});
  }
  await writeFile(out+"geometria.json",JSON.stringify(measurements,null,2)+"\n");
},true),35000);

async function tap(control:Locator) {
  expect(await size(control),String(control)).toBeGreaterThanOrEqual(44);
  await control.tap();
}

async function validateMidi(page:Page,press:()=>Promise<unknown>) {
  const [download]=await Promise.all([page.waitForEvent("download",{timeout:15000}),press()]);
  const data=await readFile(await download.path());
  expect(data.subarray(0,4).toString()).toBe("MThd");
  expect(download.suggestedFilename()).toMatch(/\.mid$/i);
}

for (const [width,height] of [[360,800],[800,360],[768,1024],[1024,768]] as const) {
  test("SM-57 · cinco percursos sem arraste em "+width+" × "+height,()=>scene(async page=>{
    await page.setViewportSize({width,height});
    await settle(page);
    expect(await page.locator("html").getAttribute("lang")).toBe("pt-BR");
    await tap(page.getByRole("tab",{name:"Sinais",exact:true}));
    const accent=button(page,"Acento");
    await tap(accent);
    expect(await accent.getAttribute("aria-pressed")).toBe("true");
    expect(await button(page,"Desfazer").isVisible()).toBe(true);
    if (width===800) await check(page,"paisagem-paleta");
    await tap(button(page,"Desfazer"));
    expect(await accent.getAttribute("aria-pressed")).toBe("false");

    const library=dialog(page,"Minhas partituras");
    if (await button(page,"Nova partitura").isVisible()) await tap(button(page,"Nova partitura"));
    else {
      await tap(button(page,"Minhas partituras, SolanoMusic"));
      await tap(library.getByRole("button",{name:"Nova partitura",exact:true}));
    }
    const form=dialog(page,"Nova partitura");
    const title=form.getByRole("textbox",{name:"Título"});
    await tap(title);
    await title.fill("Leitura conjunta");
    const instrument=form.getByRole("combobox",{name:"Instrumento"});
    expect(await size(instrument)).toBeGreaterThanOrEqual(44);
    await instrument.selectOption("duet");
    if (width===800) await check(page,"paisagem-criar");
    await tap(button(page,"Criar partitura"));
    await form.waitFor({state:"hidden"});
    const clarinet=page.getByRole("button",{name:/Selecionar Clarinete/}).first();
    await tap(clarinet);
    expect(await clarinet.getAttribute("aria-pressed")).toBe("true");
    await tap(button(page,"Mixagem"));
    const panel=dialog(page,"Mixagem");
    const solo=panel.getByRole("checkbox",{name:"Solo 2"});
    await tap(solo.locator("xpath=ancestor::label[1]"));
    expect(await solo.isChecked()).toBe(true);
    if (width===800) await check(page,"paisagem-mixagem");
    await tap(button(page,"Confirmar"));
    await panel.waitFor({state:"hidden"});

    await tap(button(page,"Minhas partituras, SolanoMusic"));
    const [chooser]=await Promise.all([
      page.waitForEvent("filechooser",{timeout:15000}),
      tap(library.getByRole("button",{name:/Importar MusicXML/})),
    ]);
    await chooser.setFiles(midi);
    const review=dialog(page,"Importar partitura");
    const grid=review.getByRole("combobox",{name:"Quantização MIDI"});
    await grid.waitFor();
    expect(await size(grid)).toBeGreaterThanOrEqual(44);
    await grid.selectOption("12");
    await review.getByText(/Nenhum ataque ou fim/).waitFor();
    if (width===800) await check(page,"paisagem-importar");
    await tap(button(page,"Abrir cópia"));
    await review.waitFor({state:"hidden"});
    expect((await current(page)).score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({duration:[1,12]});
    await tap(button(page,"Exportar"));
    await validateMidi(page,()=>tap(button(page,/^Baixar MIDI,/)));
  },true),55000);
}

test("SM-57 · o teclado alcança os comandos em paisagem e volta ao acionador",()=>scene(async page=>{
  await page.setViewportSize({width:800,height:360});
  await settle(page);
  const initial=page.getByRole("tab",{name:"Notas",exact:true});
  await tab(page,initial);
  await page.keyboard.press("ArrowRight");
  const signs=page.getByRole("tab",{name:"Sinais",exact:true});
  await focus(signs,"Mudança de aba por seta");
  await enter(page,button(page,"Acento"));
  expect(await button(page,"Desfazer").isVisible()).toBe(true);
  await tab(page,button(page,"Desfazer"));
  await page.keyboard.press("Enter");
  expect(await button(page,"Acento").getAttribute("aria-pressed")).toBe("false");
  const mix=button(page,"Mixagem");
  await enter(page,mix);
  const panel=dialog(page,"Mixagem");
  await tab(page,panel.getByRole("checkbox",{name:"Solo 1"}));
  await page.keyboard.press("Escape");
  await panel.waitFor({state:"hidden"});
  await focus(mix,"Retorno da mixagem");
  const exporting=button(page,"Exportar");
  await enter(page,exporting);
  await tab(page,button(page,/^Baixar MIDI,/));
  await check(page,"paisagem-exportar");
  await page.keyboard.press("Escape");
  await dialog(page,"Exportar").waitFor({state:"hidden"});
  await focus(exporting,"Retorno da exportação");
}),40000);

// As ferramentas ativas recebem o foco por dentro do retângulo colorido.
// Calcular o contraste a partir das cores efetivamente usadas no navegador.
async function contrastOf(control: Locator) {
  return control.evaluate(el=>{
    function luminance(rgb:string) {
      const [r,g,b]=rgb.match(/\d+/g)!.map(s=>{
        const c=Number(s)/255;
        return c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4;
      });
      return 0.2126*r!+0.7152*g!+0.0722*b!;
    }
    const style=getComputedStyle(el);
    const surface=luminance(style.backgroundColor);
    const edge=luminance(style.outlineColor);
    const ink=luminance(style.color);
    const ratio=(a:number,b:number)=>(Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
    return {outline:ratio(surface,edge),ink:ratio(surface,ink),width:parseFloat(style.outlineWidth)};
  });
}

for (const [width, height] of [[360,800], [720,540], [768,1024], [1024,768], [1440,960]] as const) {
  test("SM-57 · foco da figura ativa com o ponteiro parado em " + width + " px", () => scene(async page => {
    await page.setViewportSize({width, height});
    await settle(page);
    const control = button(page, "Semínima");
    await tab(page, control);
    expect(await control.getAttribute("aria-pressed")).toBe("true");
    const initial = await contrastOf(control);
    expect(initial.width).toBeGreaterThanOrEqual(2);
    expect(initial.outline).toBeGreaterThanOrEqual(3);
    expect(initial.ink).toBeGreaterThanOrEqual(4.5);

    await control.hover();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    await settle(page);
    await focus(control, "Retorno à figura sob o ponteiro");
    expect(await control.evaluate(el => el.matches(":hover"))).toBe(true);
    const hovered = await contrastOf(control);
    if (width === 360 || width === 1440) {
      await mkdir("build/qa", {recursive:true});
      await page.screenshot({path:"build/qa/foco-ponteiro-" + width + ".png", scale:"css"});
    }
    expect(hovered.outline).toBeGreaterThanOrEqual(3);
    expect(hovered.ink).toBeGreaterThanOrEqual(4.5);
    expect(hovered.width).toBeGreaterThanOrEqual(2);
  }), 25000);
}

for (const [width,height] of [[512,384],[384,512]] as const) {
  test("SM-57 · teclado nos cinco fluxos com área de tablet a 200% em "+width+" × "+height,()=>scene(async page=>{
    await page.setViewportSize({width,height});
    await settle(page);
    const audit=(name:string)=>check(page,"tablet-"+width+"-"+name);
    await duet(page);
    const clarinet=page.getByRole("button",{name:/Selecionar Clarinete/}).first();
    await enter(page,clarinet);
    await page.keyboard.press("d");
    const insert=dialog(page,"Inserir nota");
    expect(await insert.ariaSnapshot()).toContain("Ré4");
    await page.keyboard.press("Enter");
    await insert.waitFor({state:"hidden"});
    const position=page.getByRole("status").filter({hasText:/Clarinete.*Ré4.*Dó4.*Compasso 1.*Voz 1/});
    expect(await position.count()).toBeGreaterThan(0);
    await audit("dueto");

    await tab(page,page.getByRole("tab",{name:"Notas",exact:true}));
    await page.keyboard.press("ArrowRight");
    const accent=button(page,"Acento");
    await enter(page,accent);
    expect(await accent.getAttribute("aria-pressed")).toBe("true");
    await audit("paleta");
    await page.keyboard.press("Control+z");
    expect(await accent.getAttribute("aria-pressed")).toBe("false");

    const mix=button(page,"Mixagem");
    await enter(page,mix);
    const panel=dialog(page,"Mixagem");
    const solo=panel.getByRole("checkbox",{name:"Solo 2"});
    await tab(page,solo);
    await page.keyboard.press("Space");
    expect(await solo.isChecked()).toBe(true);
    await audit("mixagem");
    await enter(page,button(page,"Confirmar"));
    await panel.waitFor({state:"hidden"});
    await focus(mix,"Volta da mixagem");

    await enter(page,button(page,"Minhas partituras, SolanoMusic"));
    const library=dialog(page,"Minhas partituras");
    const [chooser]=await Promise.all([page.waitForEvent("filechooser",{timeout:15000}),
      enter(page,library.getByRole("button",{name:/Importar MusicXML/}))]);
    await chooser.setFiles(midi);
    const review=dialog(page,"Importar partitura");
    const grid=review.getByRole("combobox",{name:"Quantização MIDI"});
    await tab(page,grid);
    await page.keyboard.press("ArrowUp");
    await review.getByText(/Nenhum ataque ou fim/).waitFor();
    await focus(grid,"Quantização revisada");
    await audit("importar");
    await enter(page,button(page,"Abrir cópia"));
    await review.waitFor({state:"hidden"});
    expect((await current(page)).score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({duration:[1,12]});

    const exporting=button(page,"Exportar");
    await enter(page,exporting);
    await tab(page,button(page,/^Baixar MIDI,/));
    await audit("exportar");
    await page.screenshot({path:out+"exportar-"+width+".png",scale:"css"});
    await validateMidi(page,()=>page.keyboard.press("Enter"));
    await dialog(page,"Exportar").waitFor({state:"hidden"});
    await focus(exporting,"Volta depois de baixar MIDI");
  }),60000);
}
