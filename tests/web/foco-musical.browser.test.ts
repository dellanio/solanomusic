import { expect, test } from "vitest";
import type { Page } from "playwright-core";
import { createScore, writeAt } from "../../src/web/music";
import { button, current, dialog, duet, enter, focus, scene, tab } from "./accessible";
import { openStored } from "./stored-project";

async function fixture(page:Page,count=8) {
  const p=createScore("Passagem entre sistemas","clarinet",count);
  for (const [i,bar] of p.score.parts[0]!.measures.entries()) {
    if (i%2===0) writeAt(bar.voices[0]!,[0,1],[1,1],60);
  }
  await openStored(page,p);
  await page.locator(".staff svg").first().waitFor();
  await tab(page,page.locator(".staff").first());
  return p;
}

async function settle(page:Page) {
  await page.evaluate(()=>new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
}

// Uma pauta pode ser mais alta do que o espaço visível. O cursor deve estar
// descoberto e pertencer à pauta que receberá Enter no próximo passo.
async function at(page:Page,bar:number,beat="1") {
  await settle(page);
  const state=await page.locator(".workspace").evaluate(area=>{
    const cursor=area.querySelector(".staff-selection line");
    const target=cursor?.closest(".staff");
    const bounds=cursor?.getBoundingClientRect();
    const panel=area.getBoundingClientRect();
    const style=target&&getComputedStyle(target);
    return {
      announced:document.querySelector(".statusbar [role=status]")?.textContent,
      focused:!!target && target===document.activeElement && target.matches(":focus-visible"),
      outlined:!!style && ((style.outlineStyle!=="none"&&parseFloat(style.outlineWidth)>0)||style.boxShadow!=="none"),
      visible:!!bounds && bounds.top>=panel.top && bounds.bottom<=panel.bottom &&
        !!target?.contains(document.elementFromPoint(bounds.left,bounds.top+bounds.height/2)),
    };
  });
  expect(state.announced).toContain("Compasso "+bar+", tempo "+beat+", Voz 1");
  expect.soft(state,"A pauta do cursor deve receber o próximo comando").toMatchObject({
    focused:true,outlined:true,visible:true,
  });
}

async function inspect(page:Page,bar:number,detail:string) {
  await page.keyboard.press("Enter");
  const panel=dialog(page,"Eventos e propriedades");
  await settle(page);
  expect(await panel.isVisible(),"Enter abre a leitura do evento atual").toBe(true);
  const info=panel.getByRole("region",{name:"Evento em foco"});
  const text=await info.innerText();
  expect(text).toContain("Compasso "+bar+" · Tempo 1 · Voz 1");
  expect(text).toContain(detail);
  await page.keyboard.press("Escape");
  await panel.waitFor({state:"hidden"});
}

async function jump(page:Page,bar:number,beat=1,fraction="") {
  await page.keyboard.press("Control+g");
  const panel=dialog(page,"Posição na partitura");
  await panel.waitFor();
  for(const [name,value] of [["Compasso",bar],["Tempo",beat]] as const) {
    await tab(page,panel.getByRole("spinbutton",{name,exact:true}));
    await page.keyboard.press("Control+a");
    await page.keyboard.type(String(value));
  }
  if (fraction) {
    await tab(page,panel.getByRole("textbox",{name:"Fração adicional de tempo"}));
    await page.keyboard.type(fraction);
  }
  await page.keyboard.press("Enter");
  await panel.waitFor({state:"hidden"});
}

for (const [width,height] of [[512,384],[1440,900]] as const) {
  test("SM-57 · atravessar um sistema com setas e Enter conserva a pauta em "+width+" px",()=>scene(async page=>{
    await page.setViewportSize({width,height});
    const p=await fixture(page);
    const next=Number(await page.locator(".system").nth(1).getAttribute("data-bar"));
    expect(next%2).toBe(1);
    await page.keyboard.press("Escape");
    for(let i=1;i<next;i++) await page.keyboard.press("ArrowRight");
    await at(page,next);
    await inspect(page,next,"Ré4");
    await at(page,next);
    await page.keyboard.press("Shift+ArrowLeft");
    expect(await button(page,/^Ir para compasso e tempo/).innerText()).toContain("2 itens");
    await at(page,next-1);
    await inspect(page,next-1,"Pausa");
    await at(page,next-1);
    expect(await current(page)).toEqual(p);
  }),35000);
}

test("SM-57 · Ctrl+G chega à nota e à pausa em página distante sem editar ou perder a fração",()=>scene(async page=>{
  await page.setViewportSize({width:512,height:384});
  const p=await fixture(page,64);
  expect(await page.locator(".paper").count()).toBeGreaterThan(4);
  await jump(page,63);
  await at(page,63);
  await inspect(page,63,"Dó4");
  await at(page,63);
  await jump(page,64,2,"1/2");
  await at(page,64,"2,5");
  await inspect(page,64,"Pausa");
  await at(page,64,"2,5");
  await page.keyboard.press("Control+g");
  const panel=dialog(page,"Posição na partitura");
  await panel.waitFor();
  expect(await panel.getByRole("textbox",{name:"Fração adicional de tempo"}).inputValue()).toBe("1/2");
  await page.keyboard.press("Escape");
  await panel.waitFor({state:"hidden"});
  await at(page,64,"2,5");
  expect(await current(page)).toEqual(p);
}),40000);

test("SM-57 · Enter sobre uma pausa na escrita permite ler sem gravar altura implícita",()=>scene(async page=>{
  const p=await fixture(page,2);
  await page.keyboard.press("ArrowRight");
  await at(page,2);
  await page.keyboard.press("Enter");
  await settle(page);
  expect(await current(page)).toEqual(p);
  expect(await dialog(page,"Eventos e propriedades").isVisible()).toBe(true);
  await page.keyboard.press("Escape");
  await at(page,2);
  await page.keyboard.press("ArrowUp");
  await dialog(page,"Inserir nota").waitFor();
  await page.keyboard.press("Escape");
  await at(page,2);
  expect(await current(page)).toEqual(p);
  // N dá uma ordem explícita de escrita mesmo quando as setas precederam a ação.
  await page.keyboard.press("n");
  await page.keyboard.press("Enter");
  expect((await current(page)).score.parts[0]!.measures[1]!.voices[0]!.events[0]).toMatchObject({kind:"note",duration:[1,4]});
  await page.keyboard.press("Control+z");
  expect(await current(page)).toEqual(p);
}),30000);

test("SM-57 · os extremos da leitura mantêm o foco e recusam outro avanço",()=>scene(async page=>{
  const p=await fixture(page,2);
  await enter(page,button(page,"Eventos e propriedades"));
  const panel=dialog(page,"Eventos e propriedades");
  const currentEvent=panel.getByRole("region",{name:"Evento em foco"});
  for(const [name,bar] of [["Próximo evento",2],["Evento anterior",1]] as const) {
    const control=button(page,name);
    await enter(page,control);
    await settle(page);
    expect(await control.isDisabled()).toBe(true);
    await focus(control,"Extremo da leitura · "+name);
    await page.keyboard.press("Enter");
    expect(await currentEvent.innerText()).toContain("Compasso "+bar);
  }
  await page.keyboard.press("Escape");
  await panel.waitFor({state:"hidden"});
  await focus(button(page,"Eventos e propriedades"),"Voltar ao botão de leitura");
  expect(await current(page)).toEqual(p);
}),35000);

test("SM-57 · Alt+2 foca Sinais e a saída da paleta devolve o teclado à pauta",()=>scene(async page=>{
  await page.setViewportSize({width:512,height:384});
  const p=await fixture(page);
  await page.keyboard.press("Alt+2");
  const signs=page.getByRole("tab",{name:"Sinais",exact:true});
  await settle(page);
  await focus(signs,"Aba Sinais");
  for (const [key,name] of [[8,"Favoritos"],[1,"Notas"],[2,"Sinais"]] as const) {
    await page.keyboard.press("Alt+"+key);
    const active=page.getByRole("tab",{name,exact:true});
    await settle(page);
    await focus(active,"Aba selecionada no teclado · "+name);
    const inside=await active.evaluate(el=>{
      const b=el.getBoundingClientRect();
      const viewport=el.closest('[role="tablist"]')!.getBoundingClientRect();
      return b.left>=viewport.left && b.right<=viewport.right;
    });
    expect.soft(inside,"A aba "+name+" deve ficar inteira na faixa visível").toBe(true);
  }
  await page.keyboard.press("Control+k");
  const search=page.getByRole("searchbox",{name:"Pesquisar símbolo"});
  await search.waitFor();
  await page.keyboard.type("Acento");
  await page.keyboard.press("ArrowDown");
  await focus(button(page,/^Acento /),"Símbolo da busca");
  await page.keyboard.press("Escape");
  await focus(button(page,"Buscar símbolos"),"Saída da busca");
  await page.keyboard.press("Escape");
  await at(page,1);
  expect(await current(page)).toEqual(p);
}),35000);

for (const reading of [false,true]) {
  const origin=reading?"as propriedades":"a pauta";
  test("SM-57 · girar a tela com "+origin+" em foco preserva o compasso",()=>scene(async page=>{
    await page.setViewportSize({width:512,height:384});
    const p=await fixture(page);
    await page.keyboard.press("Escape");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await at(page,3);
    const panel=dialog(page,"Eventos e propriedades");
    if (reading) {
      await page.keyboard.press("Enter");
      await panel.waitFor();
    }
    await page.setViewportSize({width:800,height:360});
    await page.waitForFunction(()=>!document.querySelector('.system[data-bar="3"]'));
    if (reading) {
      await focus(panel.getByRole("combobox",{name:"Pauta para leitura"}),"Manter o foco no diálogo");
      await page.keyboard.press("Escape");
      await panel.waitFor({state:"hidden"});
    }
    await at(page,3);
    await inspect(page,3,"Ré4");
    expect(await current(page)).toEqual(p);
  }),35000);
}

test("SM-57 · fechar a paleta adicional devolve o foco ao botão que a abriu",()=>scene(async page=>{
  await page.setViewportSize({width:1440,height:900});
  const opener=button(page,"Abrir outra paleta");
  await enter(page,opener);
  const panel=page.getByRole("complementary",{name:"Paleta adicional"});
  const close=panel.getByRole("button",{name:"Fechar paleta",exact:true});
  await close.waitFor();
  for(let i=0;i<80 && !await close.evaluate(el=>el===document.activeElement);i++)
    await page.keyboard.press("Shift+Tab");
  await focus(close,"Voltar até o cabeçalho da paleta adicional");
  await page.keyboard.press("Escape");
  await panel.waitFor({state:"hidden"});
  await focus(opener,"Volta da paleta adicional");
}),35000);

test("SM-57 · a pauta mantém texto, contexto tonal e leitura de eventos sem anunciar códigos da fonte",()=>scene(async page=>{
  const p=createScore("Leitura de símbolos","clarinet",2);
  const line=p.score.parts[0]!.measures[0]!.voices[0]!;
  writeAt(line,[0,1],[1,4],60);
  Object.assign(line.events[0]!,{marks:["accent","mf"],lyrics:["Sol","Mar"],text:"Com leveza",chord:"C/G"});
  await openStored(page,p);
  const staff=page.locator(".staff").first();
  const svg=staff.locator("svg").first();
  await svg.waitFor();
  const privateCode=/[\uE000-\uF8FF]/;
  expect(await svg.textContent(),"O desenho deve conservar os glifos musicais").toMatch(privateCode);
  const snapshot=await staff.ariaSnapshot();
  expect.soft(snapshot).not.toMatch(privateCode);
  for (const label of ["Pauta, voz 1","Clarinete","Clave de Sol","Ré maior","4/4","Eventos e propriedades"])
    expect.soft(snapshot).toContain(label);

  // A árvore do Chromium permite conferir que o texto comum sobrevive ao
  // nome do SVG. A pronúncia pelo leitor de tela requer avaliação humana.
  const session=await page.context().newCDPSession(page);
  const {nodes}=await session.send("Accessibility.getFullAXTree");
  await session.detach();
  const text=nodes.filter(n=>!n.ignored && n.role?.value==="StaticText").map(n=>n.name?.value);
  expect.soft(text.join(" ")).not.toMatch(privateCode);
  for(const content of ["D/A","Com leveza","Sol","Mar"]) expect(text).toContain(content);
  await tab(page,staff);
  await page.keyboard.press("Enter");
  const panel=dialog(page,"Eventos e propriedades");
  const info=panel.getByRole("region",{name:"Evento em foco"});
  const reading=await info.innerText();
  for (const detail of ["Ré4","Dó4","Semínima","Acento","Sol","Mar","D/A","Com leveza"])
    expect(reading).toContain(detail);
  await enter(page,button(page,"Próximo evento"));
  expect(await info.innerText()).toContain("Pausa");
  await page.keyboard.press("Escape");
  await panel.waitFor({state:"hidden"});
  await at(page,1);
  await enter(page,button(page,"Altura escrita"));
  await settle(page);
  expect.soft(await staff.ariaSnapshot()).toContain("Dó maior");
  expect.soft(await staff.ariaSnapshot()).not.toMatch(privateCode);
  expect(await current(page)).toEqual(p);
}),40000);

for (const system of [0,1]) {
  test("SM-57 · Tab e Enter leem a pausa de uma nova obra no sistema "+(system+1),()=>scene(async page=>{
    await page.setViewportSize({width:512,height:384});
    await duet(page);
    const p=await current(page);
    const row=page.locator(".system").nth(system);
    const bar=Number(await row.getAttribute("data-bar"));
    await tab(page,row.locator(".staff").first());
    await inspect(page,bar,"Pausa");
    await at(page,bar);
    expect(await current(page)).toEqual(p);
  }),35000);
}
