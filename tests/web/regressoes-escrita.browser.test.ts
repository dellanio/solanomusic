import { readFile } from "node:fs/promises";
import type { Page } from "playwright-core";
import { expect, test } from "vitest";
import type { Project } from "../../src/core/archive";
import { createScore, writeAt } from "../../src/web/music";
import { setHit } from "../../src/core/instruments/kit";
import { makeTriplet } from "../../src/core/region";
import { sum } from "../../src/core/time";
import { messages } from "../core/play/sample";
import { button, current, dialog, scene } from "./accessible";
import { openStored, reloadStored } from "./stored-project";

async function open(page:Page,project:Project) {
  await page.setViewportSize({width:1440,height:960});
  await openStored(page,project);
  await painted(page);
}

async function painted(page:Page) {
  await page.locator(".staff svg").first().waitFor();
  await page.evaluate(async()=>{
    await document.fonts.ready;
    await new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
  });
}

async function saved(page:Page,p:Project,revision:number) {
  await page.waitForFunction(({id,revision})=>{
    const raw=localStorage.getItem("solano:obra:"+id);
    return raw && JSON.parse(raw).project.score.revision===revision;
  },{id:p.score.id,revision});
  return current(page);
}

async function reopen(page:Page,p:Project) {
  await reloadStored(page,p.score.id);
  await painted(page);
  expect(await current(page)).toEqual(p);
}

function head(page:Page,id:string) {
  return page.locator('.staff [data-event-id="'+id+'"]').first();
}

async function command(page:Page,name:string) {
  await page.locator(".staff").first().focus();
  await page.keyboard.press("Control+k");
  const palette=page.locator('[data-palette="primary"]');
  await palette.locator("input").first().fill(name);
  await palette.getByRole("button",{name:new RegExp("^"+name+" ")}).first().click();
}

async function midi(page:Page) {
  await button(page,"Exportar").first().click();
  const panel=dialog(page,"Exportar");
  const [file]=await Promise.all([
    page.waitForEvent("download"),
    panel.getByRole("button",{name:/^Baixar MIDI,/,exact:true}).click(),
  ]);
  const bytes=await readFile(await file.path());
  expect(bytes.subarray(0,4).toString()).toBe("MThd");
  if (await panel.isVisible()) await page.keyboard.press("Escape");
  await panel.waitFor({state:"hidden"});
  const quarter=bytes.readUInt16BE(12);
  const tracks=messages(bytes);
  const notes=tracks.slice(1).map(track=>track.filter(e=>(e.status>>4)===9 && e.data[1]!>0)
    .map(e=>({midi:e.data[0]!,beat:e.tick/quarter,channel:e.status&15})));
  return {notes,tracks,quarter};
}

test("M01 · escrever a semínima no tempo três e voltar ao compasso vazio em um único passo",()=>scene(async page=>{
  const p=createScore("Terceiro tempo","flute",1);
  await open(page,p);
  const point=await page.locator("[data-measure-id]").first().evaluate(el=>{
    const box=el.getBoundingClientRect();
    return {x:box.left+box.width*0.57,y:box.top+box.height*0.56};
  });
  await page.mouse.click(point.x,point.y);
  const result=await saved(page,p,1);
  const voices=result.score.parts[0]!.measures[0]!.voices;
  expect(voices[0]!.events.map(e=>[e.kind,e.start,e.duration])).toEqual([
    ["rest",[0,1],[1,2]],["note",[1,2],[1,4]],["rest",[3,4],[1,4]],
  ]);
  expect(voices.slice(1)).toEqual(p.score.parts[0]!.measures[0]!.voices.slice(1));
  await button(page,"Desfazer").first().click();
  expect(await saved(page,p,0)).toEqual(p);
  await reopen(page,p);
}),35000);

test("M02 · a anacruse de 1/16 conserva o 4/4 e a posição dos ataques no compasso seguinte",()=>scene(async page=>{
  const p=createScore("Entrada breve","flute",2);
  const bars=p.score.parts[0]!.measures;
  for (const bar of bars) writeAt(bar.voices[0]!,[0,1],[1,4],72);
  await open(page,p);
  await command(page,"Anacruse");
  const form=dialog(page,"Anacruse");
  await form.locator('select[name="value"]').selectOption("16");
  await button(page,"Confirmar").click();
  await form.waitFor({state:"hidden"});
  const result=await saved(page,p,1);
  const [pickup,...later]=result.score.parts[0]!.measures;
  expect(pickup).toMatchObject({pickup:[1,16],meter:[4,4]});
  for (const v of pickup!.voices) expect(sum(v.events.map(e=>e.duration))).toEqual([1,16]);
  expect(later).toEqual(bars);
  await reopen(page,result);
  // A fórmula 4/4 é desenhada com dois glifos timeSig4 da fonte SMuFL.
  const ink=await page.locator(".staff svg").first().textContent();
  expect(ink?.split("\uE084").length).toBeGreaterThanOrEqual(3);
  // A aplicação troca a grade pela prova de impressão no próprio beforeprint.
  await page.evaluate(()=>window.addEventListener("beforeprint",()=>{
    const ink=document.querySelector("article.paper.proof .staff svg")?.textContent??"";
    document.documentElement.dataset.fours=String(ink.split("\uE084").length-1);
  },{once:true}));
  const pdf=await page.pdf({preferCSSPageSize:true});
  expect(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
  expect(await page.locator("html").getAttribute("data-fours")).toBe("2");
  await page.locator("article.proof").first().waitFor({state:"hidden"});
  const {notes,tracks,quarter}=await midi(page);
  expect(notes[0]!.map(n=>n.beat)).toEqual([0.25,4.25]);
  // O condutor reafirma a fórmula no primeiro tempo forte após a anacruse.
  expect(tracks[0]!.filter(e=>e.type===0x58).map(e=>[e.tick/quarter,...e.data.slice(0,2)]))
    .toEqual([[0,4,2],[0.25,4,2]]);
}),35000);

test("M03 · Delete na voz dois apaga, oculta e reexibe uma única pausa sem deslocar a primeira voz",()=>scene(async page=>{
  const p=createScore("Duas vozes","flute",1);
  const [one,two]=p.score.parts[0]!.measures[0]!.voices;
  writeAt(one!,[0,1],[1,1],60);
  const id=writeAt(two!,[1,2],[1,4],76);
  await open(page,p);
  await head(page,id).click();
  expect(await page.locator(".position").textContent()).toContain("Voz 2");
  let last=p;
  for (const [i,hidden] of [false,true,false].entries()) {
    await page.keyboard.press("Delete");
    last=await saved(page,p,i+1);
    const voices=last.score.parts[0]!.measures[0]!.voices;
    expect(voices[0]).toEqual(one);
    const events=voices[1]!.events;
    expect(events.map(e=>e.id)).toEqual(two!.events.map(e=>e.id));
    expect(events.filter(e=>e.id===id)).toEqual([{kind:"rest",id,hidden,start:[1,2],duration:[1,4]}]);
    expect(sum(events.map(e=>e.duration))).toEqual([1,1]);
  }
  await reopen(page,last);
  expect((await midi(page)).notes[0]!.map(n=>n.midi)).toEqual([60]);
}),35000);

test("M04 · atravessar a barra com prolongamento produz um ataque MIDI, expressão produz dois",()=>scene(async page=>{
  const p=createScore("Sustentação","flute",2);
  const [first,last]=p.score.parts[0]!.measures;
  const id=writeAt(first!.voices[0]!,[3,4],[1,4],67);
  writeAt(last!.voices[0]!,[0,1],[1,4],67);
  await open(page,p);
  let prior=p;
  for (const [i,kind] of (["tie","slur"] as const).entries()) {
    await head(page,id).click();
    await command(page,kind==="tie"?"Ligadura de prolongamento":"Ligadura de expressão");
    const next=await saved(page,prior,i+1);
    const note=next.score.parts[0]!.measures[0]!.voices[0]!.events.find(e=>e.id===id)!;
    expect(note.marks).toEqual([kind]);
    expect(next.score.parts[0]!.measures[1]).toEqual(last);
    await reopen(page,next);
    expect((await midi(page)).notes[0]!.map(n=>[n.beat,n.midi]))
      .toEqual(kind==="tie"?[[3,67]]:[[3,67],[4,67]]);
    prior=next;
  }
}),45000);

test("M05 · a tercina no tempo dois atravessa as partes em som real, o recorte parcial exige decisão",()=>scene(async page=>{
  const p=createScore("Recorte do pulso",["flute","clarinet"],2);
  const id=writeAt(p.score.parts[0]!.measures[0]!.voices[0]!,[1,4],[1,4],62);
  const target=p.score.parts[1]!.measures[0]!.voices[0]!;
  writeAt(target,[0,1],[1,4],60);
  writeAt(target,[3,4],[1,4],60);
  p.score=makeTriplet(p.score,id);
  const [source,dest]=p.score.parts;
  await open(page,p);
  await button(page,"Página").first().click();
  await dialog(page,"Página e exercícios").getByRole("button",{name:"Região",exact:true}).click();
  const panel=dialog(page,"Editar região");
  const field=(name:string)=>panel.getByLabel(name,{exact:true});
  await field("Início no compasso").fill("1/4");
  await field("Fim no compasso").fill("5/12");
  await field("Pauta de destino").selectOption(dest!.id);
  await field("Compasso de destino").fill("1");
  await field("Entrada no destino").fill("1/4");
  expect(await field("Alturas ao colar").inputValue()).toBe("sound");
  const apply=button(page,"Aplicar à região");
  await button(page,"Ver prévia").click();
  await panel.getByRole("alert").filter({hasText:/quiáltera/i}).waitFor();
  expect(await apply.count()).toBe(0);
  const detach=panel.locator("input[name=detach]");
  await detach.check();
  await button(page,"Ver prévia").click();
  const preview=panel.getByRole("region",{name:"Prévia da região"});
  expect(await preview.innerText()).toMatch(/agrupamento incompleto/i);
  expect(await apply.isDisabled()).toBe(true);
  expect(await current(page)).toEqual(p);
  await detach.uncheck();
  await field("Fim no compasso").fill("1/2");
  await button(page,"Ver prévia").click();
  expect(await preview.innerText()).toContain("Duração 1/4");
  expect(await current(page)).toEqual(p);
  await apply.click();
  await panel.waitFor({state:"hidden"});
  const result=await saved(page,p,1);
  expect(result.score.parts[0]).toEqual(source);
  const copy=result.score.parts[1]!;
  expect(copy.measures[1]).toEqual(dest!.measures[1]);
  expect(copy.measures[0]!.voices.slice(1)).toEqual(dest!.measures[0]!.voices.slice(1));
  const voice=copy.measures[0]!.voices[0]!;
  const group=voice.events.filter(e=>e.tuplet);
  expect(group.map(e=>[e.start,e.duration,e.kind==="note"&&e.midi])).toEqual([
    [[1,4],[1,12],62],[[1,3],[1,12],62],[[5,12],[1,12],62],
  ]);
  expect(new Set(group.map(e=>e.tuplet)).size).toBe(1);
  expect(group[0]!.tuplet).not.toBe(source!.measures[0]!.voices[0]!.events[1]!.tuplet);
  expect(voice.events.filter(e=>e.kind==="note"&&!e.tuplet)).toEqual(target.events.filter(e=>e.kind==="note"));
  expect(sum(voice.events.map(e=>e.duration))).toEqual([1,1]);
  await reopen(page,result);
  expect((await midi(page)).notes.map(track=>track.map(n=>n.midi))).toEqual([[62,62,62],[60,62,62,62,60]]);
}),45000);

test("M06 · editar a parte, mover sua quebra e restaurar o layout conserva a correção na grade",()=>scene(async page=>{
  const p=createScore("Quebra da parte",["flute","clarinet"],4);
  const part=p.score.parts[1]!;
  const id=writeAt(part.measures[0]!.voices[0]!,[0,1],[1,4],60);
  p.layouts.overrides=[{partId:part.id,pageBreaks:[part.measures[1]!.id]}];
  await open(page,p);
  const view=page.getByLabel("Vista da partitura");
  const papers=page.locator("article.paper");
  const start=()=>papers.nth(1).locator(".system").first().getAttribute("data-bar");
  expect(await papers.count()).toBe(1);
  await view.selectOption(part.id);
  expect(await start()).toBe("2");
  await head(page,id).click();
  await page.keyboard.press("ArrowUp");
  const corrected=await saved(page,p,1);
  expect(corrected.score.parts[1]!.measures[0]!.voices[0]!.events[0]).toMatchObject({id,midi:61});
  await button(page,"Página").first().click();
  await page.locator("input[name=pages]").fill("3");
  await button(page,"Aplicar diagramação").click();
  const moved=await saved(page,p,2);
  expect(await start()).toBe("3");
  expect(moved.score.parts).toEqual(corrected.score.parts);
  expect(moved.layouts.overrides).toMatchObject([{partId:part.id,pageBreaks:[part.measures[2]!.id]}]);
  await view.selectOption("");
  expect(await papers.count()).toBe(1);
  await head(page,id).waitFor();
  await view.selectOption(part.id);
  await button(page,"Página").first().click();
  await button(page,"Restaurar layout").click();
  const restored=await saved(page,p,3);
  expect(restored.layouts.overrides?.some(item=>item.partId===part.id)).toBeFalsy();
  expect(restored.score.parts).toEqual(corrected.score.parts);
  expect(await papers.count()).toBe(1);
  await reopen(page,restored);
  expect((await midi(page)).notes[1]!.map(n=>n.midi)).toEqual([61]);
}),40000);

test("M07 · manter som ou posição na sexta corda muda a TAB e nunca duplica o ataque",()=>scene(async page=>{
  const p=createScore("Corda grave","guitar",1);
  const voice=p.score.parts[0]!.measures[0]!.voices[0]!;
  const id=writeAt(voice,[0,1],[1,4],43);
  Object.assign(voice.events[0]!,{tab:{string:6,fret:3}});
  await open(page,p);
  const tab=page.locator('.staff [data-tab-event="'+id+'"]');
  expect(await tab.allTextContents()).toEqual(["3"]);
  const panel=dialog(page,"Afinação e TAB");
  const pitch=panel.locator("input[name=tuning-6]");
  const mode=panel.locator("select[name=retune]");
  const confirm=button(page,"Confirmar");
  await button(page,"Afinação e TAB").first().click();
  await pitch.fill("44");
  await confirm.click();
  await panel.getByRole("alert").filter({hasText:/compasso 1/i}).waitFor();
  expect(await current(page)).toEqual(p);
  expect(await tab.allTextContents()).toEqual(["3"]);
  await pitch.fill("38");
  await mode.selectOption("pitch");
  await confirm.click();
  await panel.waitFor({state:"hidden"});
  const same=await saved(page,p,1);
  expect(same.score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({id,midi:43,tab:{string:6,fret:5}});
  expect(await tab.allTextContents()).toEqual(["5"]);
  expect((await midi(page)).notes.flat().map(n=>n.midi)).toEqual([43]);
  await button(page,"Afinação e TAB").first().click();
  await pitch.fill("40");
  await mode.selectOption("position");
  await confirm.click();
  await panel.waitFor({state:"hidden"});
  const position=await saved(page,p,2);
  expect(position.score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({id,midi:45,tab:{string:6,fret:5}});
  await reopen(page,position);
  expect(await tab.allTextContents()).toEqual(["5"]);
  expect((await midi(page)).notes.flat().map(n=>n.midi)).toEqual([45]);
}),45000);

test("M08 · Ré4 escrito no clarinete dá um único Dó4 em três arquivos MIDI sem alterar a revisão",()=>scene(async page=>{
  const p=createScore("Leitura em Si bemol",["clarinet","flute"],1);
  const id=writeAt(p.score.parts[0]!.measures[0]!.voices[0]!,[0,1],[1,4],60);
  await open(page,p);
  const label=page.getByRole("status").filter({hasText:/Clarinete/});
  await label.filter({hasText:/Altura escrita Ré4.*Som real Dó4/}).first().waitFor({state:"attached"});
  const height=async()=>Number(await head(page,id).getAttribute("y"));
  const written=await height();
  const group=page.getByRole("group",{name:"Grade e partes"});
  for (const [i,view] of ["Altura escrita","Som real","Altura escrita"].entries()) {
    const toggle=group.getByRole("button",{name:view,exact:true});
    await toggle.waitFor();
    if (view==="Altura escrita") expect(await height()).toBe(written);
    else expect(await height()).toBeGreaterThan(written);
    expect((await midi(page)).notes.flat().map(n=>n.midi)).toEqual([60]);
    expect(await current(page)).toEqual(p);
    if (i<2) await toggle.click();
    await painted(page);
  }
  await reopen(page,p);
  expect(await height()).toBe(written);
}),45000);

test("M09 · duas técnicas de chimbal na mesma linha usam os sons do mapa na prévia e no MIDI",()=>scene(async page=>{
  const p=createScore("Duas técnicas","kit",1);
  const voice=p.score.parts[0]!.measures[0]!.voices[0]!;
  const ids=["closed","open"].map((hit,i)=>{
    const id=writeAt(voice,i?[1,4]:[0,1],[1,4],i?46:42);
    const event=voice.events.find(e=>e.id===id)!;
    if (event.kind!=="note") throw new Error("Falta a nota de controle.");
    setHit(p.instruments[0]!,event,hit);
    return id;
  });
  await open(page,p);
  const panel=dialog(page,"Mapa de percussão");
  const field=(name:string)=>panel.locator('[name="'+name+'"]');
  await button(page,"Mapa de percussão").first().click();
  await field("hit").selectOption("open");
  await field("hitAction").selectOption("edit");
  await field("hitName").fill("Chimbal aberto de ensaio");
  await field("hitMidi").fill("54");
  await field("applyLinked").check();
  await button(page,"Confirmar").click();
  await panel.waitFor({state:"hidden"});
  const after=await saved(page,p,1);
  await reopen(page,after);
  const kit=after.instruments.find(i=>i.id===after.score.parts[0]!.instrumentId)!.kit!;
  expect(kit.find(k=>k.id==="closed")).toMatchObject({line:5,midi:42,head:"X"});
  expect(kit.find(k=>k.id==="open")).toMatchObject({line:5,midi:54,head:"CX",name:"Chimbal aberto de ensaio"});
  expect(await head(page,ids[0]!).getAttribute("y")).toBe(await head(page,ids[1]!).getAttribute("y"));
  // Observar osciladores reais, sem trocar o áudio por um simulador.
  await page.evaluate(()=>{
    const osc=OscillatorNode.prototype;
    const start=osc.start;
    const param=AudioParam.prototype;
    const decay=param.exponentialRampToValueAtTime;
    const target=new WeakMap<AudioParam,number>();
    param.exponentialRampToValueAtTime=function(value,time) {
      target.set(this,value);
      return decay.call(this,value,time);
    };
    osc.start=function(when?:number) {
      // No golpe, a chave identifica o fim da curva de frequência.
      const hz=target.get(this.frequency) ?? this.frequency.value;
      const key=Math.round(69+12*Math.log2(hz/440));
      document.body.dataset.audition=(document.body.dataset.audition??"")+key+" ";
      return start.call(this,when);
    };
  });
  await button(page,"Mapa de percussão").first().click();
  for (const hit of ["closed","open"]) {
    await field("hit").selectOption(hit);
    await button(page,"Pré-escutar golpe").click();
    expect(await current(page)).toEqual(after);
  }
  expect(await page.locator("body").getAttribute("data-audition")).toBe("42 54 ");
  await button(page,"Cancelar").click();
  expect((await midi(page)).notes.flat().map(n=>[n.channel,n.midi])).toEqual([[9,42],[9,54]]);
}),45000);

test("M10 · duas casas, D.S. e Coda no painel e no arquivo, depois bloquear o salto sem destino",()=>scene(async page=>{
  const p=createScore("Roteiro de oito compassos","flute",8);
  const bars=p.score.parts[0]!.measures;
  const keys=[65,67,62,70,68,72,61,66];
  const ids=bars.map((bar,i)=>writeAt(bar.voices[0]!,[0,1],[1,4],keys[i]!));
  bars[1]!.bar="repeatStart";
  bars[2]!.bar="repeatEnd";
  for (const [i,mark] of [[2,"volta1"],[3,"volta2"],[4,"segno"],[5,"toCoda"],[6,"ds"],[7,"coda"]] as const)
    bars[i]!.voices[0]!.events[0]!.marks=[mark];
  const expected=[1,2,3,2,4,5,6,7,5,6,8];
  await open(page,p);
  const mixer=dialog(page,"Mixagem");
  await button(page,"Mixagem").first().click();
  await mixer.getByText("Ordem de execução e velocidade",{exact:true}).click();
  expect(await mixer.locator(".route").innerText()).toBe(expected.join(" → "));
  await button(page,"Cancelar").click();
  expect((await midi(page)).notes.flat().map(n=>n.midi)).toEqual(expected.map(i=>keys[i-1]));
  await head(page,ids[7]!).click();
  await command(page,"Coda");
  const lost=await saved(page,p,1);
  expect(lost.score.parts[0]!.measures[7]!.voices[0]!.events[0]!.marks??[]).not.toContain("coda");
  await page.locator(".staff").first().focus();
  await page.keyboard.press("Space");
  await page.locator(".notice").filter({hasText:/compasso 6.*Coda/i}).waitFor();
  await button(page,"Mixagem").first().click();
  await mixer.getByRole("alert").filter({hasText:/compasso 6.*Coda/i}).waitFor();
  expect(await mixer.locator(".route").count()).toBe(0);
  await button(page,"Ir ao compasso 6").click();
  await page.locator(".position").filter({hasText:/Compasso 6/}).waitFor();
  expect(await current(page)).toEqual(lost);
  await button(page,"Desfazer").first().click();
  expect(await saved(page,p,0)).toEqual(p);
}),45000);

async function verseInk(page:Page,ids:string[]) {
  await painted(page);
  const rows=await page.locator(".staff svg").evaluateAll(roots=>roots.map(root=>{
    const text=[...root.querySelectorAll("[data-syllable],[data-hyphen],[data-verse-number]")];
    const overlapping:string[]=[];
    const misplaced:string[]=[];
    const targets=[...root.querySelectorAll("[data-event-id]")];
    // A coluna de cada sílaba curta deve conter o centro da nota a que pertence.
    for (const item of root.querySelectorAll("[data-syllable],[data-melisma]")) {
      const id=item.getAttribute("data-syllable")??item.getAttribute("data-melisma")!;
      const note=targets.find(head=>head.getAttribute("data-event-id")===id);
      if (!note) { misplaced.push(id); continue; }
      const head=note.getBoundingClientRect();
      const ink=item.getBoundingClientRect();
      const x=head.left+head.width/2;
      if (x<ink.left || x>ink.right || head.bottom>=ink.top) misplaced.push(id);
    }
    for (const [i,item] of text.entries()) {
      const a=item.getBoundingClientRect();
      for (const other of text.slice(i+1)) {
        const b=other.getBoundingClientRect();
        const across=Math.min(a.right,b.right)-Math.max(a.left,b.left);
        const down=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);
        if (across>0 && down>0) overlapping.push(item.textContent+" / "+other.textContent);
      }
    }
    return {
      overlapping,misplaced,
      anchors:text.filter(t=>t.hasAttribute("data-syllable"))
        .map(t=>[t.getAttribute("data-syllable"),t.getAttribute("data-verse"),t.textContent]),
      hyphens:text.flatMap(t=>t.hasAttribute("data-hyphen")?[t.getAttribute("data-hyphen")]:[]),
      melismas:[...root.querySelectorAll("[data-melisma]")].map(t=>t.getAttribute("data-melisma")),
    };
  }));
  expect(rows.flatMap(row=>row.overlapping)).toEqual([]);
  expect(rows.flatMap(row=>row.misplaced)).toEqual([]);
  const anchors=rows.flatMap(row=>row.anchors);
  for (const [i,verse] of [["Pa","ta","_","sol","Li","ma","_","luz"],["Ce","do","_","ar","Tu","bo","_","som"]].entries()) {
    expect(anchors.filter(a=>a[1]===String(i+1))).toEqual(
      verse.flatMap((syllable,j)=>syllable==="_"?[]:[[ids[j],String(i+1),syllable]]));
  }
  expect(anchors).toHaveLength(12);
  expect(rows.flatMap(r=>r.hyphens).sort()).toEqual([ids[0],ids[0],ids[4],ids[4]].sort());
  expect(rows.flatMap(r=>r.melismas).sort()).toEqual([ids[2],ids[2],ids[6],ids[6]].sort());
}

test("M11 · as duas estrofes da segunda voz conservam hífen, melisma e âncoras ao repaginar",()=>scene(async page=>{
  const p=createScore("Leitura coral","voice",2);
  const bars=p.score.parts[0]!.measures;
  const ids=bars.flatMap(bar=>{
    writeAt(bar.voices[0]!,[0,1],[1,1],60);
    return ([[0,1],[1,4],[1,2],[3,4]] as const).map(at=>writeAt(bar.voices[1]!,at,[1,4],72));
  });
  await open(page,p);
  await head(page,ids[0]!).click();
  expect(await page.locator(".position").innerText()).toContain("Voz 2");
  await command(page,"Letra");
  const form=dialog(page,"Letra");
  await form.locator("textarea[name=value]").fill("Pa-ta _ sol Li-ma _ luz");
  await form.locator("input[name=verse]").fill("2");
  await form.locator("textarea[name=value]").fill("Ce-do _ ar Tu-bo _ som");
  await button(page,"Confirmar").click();
  await form.waitFor({state:"hidden"});
  const sung=await saved(page,p,1);
  const edited=sung.score.parts[0]!.measures;
  expect(edited.map(bar=>bar.voices[0])).toEqual(bars.map(bar=>bar.voices[0]));
  const notes=edited.flatMap(bar=>bar.voices[1]!.events.filter(e=>e.kind==="note"));
  expect(notes.map(note=>note.id)).toEqual(ids);
  expect(notes.map(note=>note.lyrics)).toEqual([
    ["Pa-","Ce-"],["ta","do"],["_","_"],["sol","ar"],
    ["Li-","Tu-"],["ma","bo"],["_","_"],["luz","som"],
  ]);
  expect(await page.locator("article.paper").count()).toBe(1);
  await verseInk(page,ids);
  await button(page,"Página").first().click();
  await page.locator("input[name=pages]").fill("2");
  await button(page,"Aplicar diagramação").click();
  const split=await saved(page,p,2);
  expect(split.score.parts).toEqual(sung.score.parts);
  await reopen(page,split);
  expect(await page.locator("article.paper").count()).toBe(2);
  await verseInk(page,ids);
}),45000);
