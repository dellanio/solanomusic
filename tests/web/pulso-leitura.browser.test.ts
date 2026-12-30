import { mkdir } from "node:fs/promises";
import type { Page } from "playwright-core";
import { expect,test } from "vitest";
import { setHit } from "../../src/core/instruments/kit";
import { createScore,writeAt } from "../../src/web/music";
import { button,check,current,dialog,enter,focus,scene,tab } from "./accessible";
import { openStored } from "./stored-project";

async function score(page:Page,width:number,responseName="Resposta") {
  await page.setViewportSize({width,height:width===360?800:960});
  const p=createScore("Pulso e vozes",["flute","clarinet"],3);
  // Seis segundos entre o início da reprodução e o ataque da segunda voz.
  p.layouts.bpm=20;
  for (const part of p.score.parts) part.measures[0]!.startNumber=40;
  const bar=p.score.parts[0]!.measures[1]!;
  writeAt(bar.voices[0]!,[0,1],[1,1],60);
  bar.voices[1]!.name="Eco";
  writeAt(bar.voices[1]!,[1,2],[1,4],64);
  const response=p.score.parts[1]!.measures[2]!.voices[1]!;
  response.name=responseName;
  writeAt(response,[0,1],[1,4],60);
  await openStored(page,p);
  await page.locator(".staff svg").first().waitFor();
  await mkdir("build/qa",{recursive:true});
  return p;
}

async function position(page:Page) {
  await page.keyboard.press("Control+g");
  const panel=dialog(page,"Posição na partitura");
  for (const name of ["Compasso","Tempo"]) {
    await tab(page,panel.getByRole("spinbutton",{name,exact:true}));
    await page.keyboard.press("Control+a");
    await page.keyboard.press("2");
  }
  const fraction=panel.getByRole("textbox",{name:"Fração adicional de tempo"});
  await tab(page,fraction);
  await page.keyboard.type("1/3");
  await page.keyboard.press("Enter");
  await panel.waitFor({state:"hidden"});
  await page.locator(".staff-selection line").first().waitFor({state:"attached"});
}

const status=(page:Page)=>page.locator(".statusbar").getByRole("status");
async function capture(page:Page,name:string,width:number) {
  await page.evaluate(async()=>{
    await document.fonts.ready;
    await new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
  });
  await page.screenshot({path:"build/qa/"+name+"-"+width+".png",scale:"css",animations:"disabled"});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBe(0);
}

for(const width of [360,1440]) {
  test("SM-57 · tempo fracionário do cursor distinto do início da nota em "+width+" px",()=>scene(async page=>{
    const p=await score(page,width);
    await position(page);
    const label=await status(page).innerText();
    expect.soft(label).toContain("Compasso 41, tempo 2 + 1/3, Voz 1");
    const location=button(page,/^Ir para compasso e tempo/);
    expect.soft(await location.innerText()).toContain("Tempo 2 + 1/3");
    await page.keyboard.press("Enter");
    const panel=dialog(page,"Eventos e propriedades");
    const reading=panel.getByRole("region",{name:"Evento em foco"});
    const text=await reading.innerText();
    expect(text).toContain("Compasso 41 (posição 2)");
    expect(text).toContain("Tempo 1");
    expect.soft(text).toMatch(/Cursor de edição.*tempo 2 \+ 1\/3/i);
    await capture(page,"tempo-fracao",width);
    await page.keyboard.press("Escape");
    await panel.waitFor({state:"hidden"});
    expect(await status(page).innerText()).toBe(label);
    expect(await current(page)).toEqual(p);
  },width===360),40000);

  test("SM-57 · pausar e avançar lê voz e número impresso sem alterar a edição em "+width+" px",()=>scene(async page=>{
    const p=await score(page,width);
    await position(page);
    const original=await status(page).innerText();
    const location=button(page,/^Ir para compasso e tempo/);
    const cursor=page.locator(".staff-selection line").first();
    const before=await cursor.getAttribute("x1");
    const activate=async(name:string)=>width===360?button(page,name).tap():enter(page,button(page,name));
    await activate("Reproduzir");
    // Acompanhar o relógio real da prévia, sem usar um atraso para adivinhar o ataque.
    await page.waitForFunction(x=>document.querySelector(".staff-selection line")?.getAttribute("x1")!==x,before);
    await activate("Pausar");
    await button(page,"Continuar").waitFor();
    expect.soft(await status(page).innerText()).toMatch(/Reprodução pausada.*Flauta.*Dó4.*Compasso 41, tempo 1, Voz 1/i);
    await activate("Avançar evento");
    expect.soft(await status(page).innerText()).toMatch(/Reprodução pausada.*Flauta.*Mi4.*Compasso 41, tempo 3, Voz 2.*Eco/i);
    expect.soft(await location.innerText()).toContain("Tempo 3");
    await activate("Avançar evento");
    const paused=await status(page).innerText();
    expect.soft(paused).toMatch(/Reprodução pausada.*Clarinete.*Ré4.*Dó4.*Compasso 42, tempo 1, Voz 2.*Resposta/i);
    expect.soft(paused).toMatch(/Edição.*Compasso 41, tempo 2 \+ 1\/3, Voz 1/i);
    expect.soft(await location.innerText()).toContain("Compasso 42");
    expect.soft(await location.innerText()).toContain("Voz 2");
    const answer=p.score.parts[1]!.measures[2]!.voices[1]!.events[0]!;
    const staff=page.locator(".staff:has(.staff-selection line)").first();
    expect.soft(await staff.locator('[data-event-id="'+answer.id+'"]').count()).toBeGreaterThan(0);
    await capture(page,"ensaio-pausado",width);
    await activate("Eventos e propriedades");
    const panel=dialog(page,"Eventos e propriedades");
    const info=panel.getByRole("region",{name:"Evento em foco"});
    const details=await info.innerText();
    for(const fragment of ["Clarinete","Compasso 42 (posição 3)","Voz 2","Ré4","Dó4","Reprodução pausada"])
      expect.soft(details).toContain(fragment);
    expect.soft(details).toMatch(/Edição.*Compasso 41.*tempo 2 \+ 1\/3/i);
    await check(page,"leitura-pausada-"+width);
    await capture(page,"leitura-pausada",width);
    await page.keyboard.press("Escape");
    await panel.waitFor({state:"hidden"});
    expect(await status(page).innerText()).toBe(paused);
    await activate("Parar");
    expect(await status(page).innerText()).toBe(original);
    if (width!==360) await focus(button(page,"Reproduzir"),"Parar devolve o foco");
    await page.keyboard.press("Control+g");
    const restored=dialog(page,"Posição na partitura");
    expect(await restored.getByRole("spinbutton",{name:"Compasso",exact:true}).inputValue()).toBe("2");
    expect(await restored.getByRole("spinbutton",{name:"Tempo",exact:true}).inputValue()).toBe("2");
    expect(await restored.getByRole("textbox",{name:"Fração adicional de tempo"}).inputValue()).toBe("1/3");
    expect(await restored.getByRole("combobox",{name:"Voz"}).inputValue()).toBe("1");
    await page.keyboard.press("Escape");
    expect(await current(page)).toEqual(p);
  },width===360),55000);

  test("SM-57 · anunciar breve e pausa de breve sem exibir o denominador interno em "+width+" px",()=>scene(async page=>{
    const p=await score(page,width);
    const label=page.getByRole("group",{name:"Modo de edição"}).getByRole("status");
    const breve=button(page,"Breve");
    if(width===360) await breve.tap();
    else await enter(page,breve);
    expect(await breve.getAttribute("aria-pressed")).toBe("true");
    expect.soft(await label.innerText()).toBe("Breve");
    await capture(page,"figura-breve",width);
    await position(page);
    if(width===360) {
      await button(page,"Página").tap();
      await button(page,"Entrada MIDI").tap();
    } else await enter(page,button(page,"Entrada MIDI"));
    const keyboard=dialog(page,"Entrada MIDI");
    expect.soft(await keyboard.innerText()).toContain("Som real · Breve (2/1)");
    expect.soft(await keyboard.innerText()).not.toContain("1/0.5");
    expect(await keyboard.locator("output").innerText()).toContain("Compasso 41 · Tempo 2 + 1/3 · Voz 1");
    await capture(page,"midi-breve",width);
    await page.keyboard.press("Escape");
    await keyboard.waitFor({state:"hidden"});
    await page.keyboard.press("r");
    expect.soft(await label.innerText()).toContain("Pausa · Breve");
    expect(await current(page)).toEqual(p);
  },width===360),35000);
}

test("SM-57 · Enter na pauta de uma parte isolada lê o golpe de outra parte sem mover a edição",()=>scene(async page=>{
  await page.setViewportSize({width:1440,height:960});
  const p=createScore("Leitura do golpe",["flute","kit"],3);
  p.layouts.bpm=20;
  for (const part of p.score.parts) part.measures[0]!.startNumber=40;
  writeAt(p.score.parts[0]!.measures[1]!.voices[0]!,[0,1],[1,1],60);
  const voice=p.score.parts[1]!.measures[2]!.voices[1]!;
  writeAt(voice,[0,1],[1,4],46);
  const attack=voice.events[0]!;
  const kit=p.instruments[1]!;
  if (attack.kind!=="note") throw new Error("A amostra precisa de um golpe.");
  setHit(kit,attack,"open");
  const hit=kit.kit!.find(h=>h.id==="open")!.name;
  await openStored(page,p);
  await page.locator(".staff svg").first().waitFor();
  const view=page.getByRole("combobox",{name:"Vista da partitura"});
  await view.selectOption(p.score.parts[0]!.id);
  await page.keyboard.press("Tab");
  await position(page);
  const editing=await status(page).innerText();
  const before=await page.locator(".staff-selection line").first().getAttribute("x1");
  await page.keyboard.press("Space");
  await page.waitForFunction(x=>document.querySelector(".staff-selection line")?.getAttribute("x1")!==x,before);
  await page.keyboard.press("Space");
  await button(page,"Continuar").waitFor();
  await enter(page,button(page,"Avançar evento"));
  expect.soft(await status(page).innerText()).toContain(hit);
  await tab(page,page.locator(".staff:has(.staff-selection line)").first());
  await page.keyboard.press("Enter");
  const panel=dialog(page,"Eventos e propriedades");
  const info=await panel.getByRole("region",{name:"Evento em foco"}).innerText();
  expect.soft(info).toContain(hit);
  expect.soft(info).toContain("Compasso 42 (posição 3)");
  expect.soft(info).toContain("Voz 2");
  await page.keyboard.press("Escape");
  await panel.waitFor({state:"hidden"});
  await enter(page,button(page,"Parar"));
  expect(await status(page).innerText()).toBe(editing);
  expect(await view.inputValue()).toBe(p.score.parts[0]!.id);
  expect(await current(page)).toEqual(p);
}),45000);

test("SM-57 · o nome longo da voz cabe na faixa e permanece inteiro na descrição acessível",()=>scene(async page=>{
  const voice="Resposta ao chamado do instrumento de sopro";
  const p=await score(page,360,voice);
  await position(page);
  const before=await page.locator(".staff-selection line").first().getAttribute("x1");
  await button(page,"Reproduzir").tap();
  await page.waitForFunction(x=>document.querySelector(".staff-selection line")?.getAttribute("x1")!==x,before);
  await button(page,"Pausar").tap();
  await button(page,"Continuar").waitFor();
  for(let i=0;i<2;i++) await button(page,"Avançar evento").tap();
  const location=button(page,/^Ir para compasso e tempo/);
  const session=await page.context().newCDPSession(page);
  for (const [width,height] of [[360,800],[512,384],[1440,960]] as const) {
    await page.setViewportSize({width,height});
    await capture(page,"voz-pausada",width);
    const measured=await location.evaluate(el=>{
      const bounds=el.closest("footer")!.getBoundingClientRect();
      const fields=Array.from(el.querySelectorAll<HTMLElement>(":scope > span"));
      const voice=fields[2]!;
      const prefix=document.createRange();
      prefix.setStart(voice.firstChild!,0);
      prefix.setEnd(voice.firstChild!,"Voz 2".length);
      const number=prefix.getBoundingClientRect(),box=voice.getBoundingClientRect();
      return {
        inside:fields.every(label=>{
          const r=label.getBoundingClientRect();
          return r.left>=bounds.left-1 && r.right<=bounds.right+1 && r.top>=bounds.top-1 && r.bottom<=bounds.bottom+1;
        }),
        number:number.left>=box.left-1 && number.right<=box.right+1,
        place:fields.slice(0,2).every(label=>label.scrollWidth<=label.clientWidth+1),
      };
    });
    expect.soft(measured,"Posição e número da voz visíveis em "+width).toEqual({inside:true,number:true,place:true});
    const {nodes}=await session.send("Accessibility.getFullAXTree");
    const accessible=nodes.find(n=>n.role?.value==="button" && String(n.name?.value).startsWith("Ir para compasso e tempo, Compasso "));
    expect(accessible?.description?.value).toContain("Voz 2 · "+voice);
    expect(await location.getAttribute("title")).toContain(voice);
  }
  await session.detach();
  await button(page,"Eventos e propriedades").tap();
  expect(await page.getByRole("region",{name:"Evento em foco"}).innerText()).toContain(voice);
  await page.keyboard.press("Escape");
  await button(page,"Parar").tap();
  expect(await current(page)).toEqual(p);
},true),45000);
