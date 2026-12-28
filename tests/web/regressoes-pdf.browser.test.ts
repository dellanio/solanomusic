import { mkdir, readFile, writeFile } from "node:fs/promises";
import { unzipSync } from "fflate";
import { PDFArray, PDFDocument, PDFRawStream } from "pdf-lib";
import type { Locator, Page } from "playwright-core";
import { expect, test } from "vitest";
import { parseProject } from "../../src/core/archive";
import { materializeBlocks } from "../../src/core/exercises";
import { applyOverride } from "../../src/layout/part";
import { createScore, writeAt } from "../../src/web/music";
import { button, current, dialog, scene } from "./accessible";
import { openStored } from "./stored-project";

const output="build/qa/i06-";
const titles=["PULSO","ESCUTA","GRUPO","FECHO"];
// Um par de palavras exclusivas marca o ataque final de cada compasso e pauta.
const tokens=[
  ["Lua Luz","Mar Sol","Som Paz","Voz Dia","Mel Fio","Sul Flor","Cal Tom","Cor Fim"],
  ["Rio Sal","Chão Céu","Pão Leite","Três Nós","Ar Pé","Vento Rua","Junco Pera","Cais Trem"],
];

function fixture() {
  const p=createScore("Quatro sinais",["flute","clarinet"],8);
  p.score.revision=18;
  const [flute,clarinet]=p.score.parts;
  p.layouts.breaks=[0,2,4,6].map(i=>flute!.measures[i]!.id);
  materializeBlocks(p).forEach((block,i)=>{block.title=titles[i]!;});
  const anchors=p.score.parts.flatMap((part,staff)=>part.measures.map((bar,i)=>{
    const v=bar.voices[0]!;
    writeAt(v,[0,1],[1,4],60);
    const id=writeAt(v,[3,4],[1,4],60);
    const last=v.events.find(e=>e.id===id)!;
    if (last.kind!=="note") throw new Error("Falta o ataque final do compasso.");
    last.lyrics=tokens[staff]![i]!.split(" ");
    if (i%2===0) Object.assign(v.events[0]!,{chord:"C"});
    return {staff,index:i+1,id,bar:bar.id,lyrics:last.lyrics};
  }));
  applyOverride(p,undefined,{pageBreaks:[flute!.measures[4]!.id]});
  applyOverride(p,clarinet!.id,{
    pageBreaks:[clarinet!.measures[2]!.id,clarinet!.measures[6]!.id],
    paper:"Carta",landscape:true,
  });
  return {p:parseProject(p),anchors};
}

type Anchor=ReturnType<typeof fixture>["anchors"][number];
type Scope="grade"|"folha"|"clarinete";

async function capture(panel:Locator,scope:Scope,anchors:Anchor[]) {
  await panel.getByRole("button",{name:"Ver prova",exact:true}).click();
  const preview=panel.getByRole("region",{name:"Prova de impressão"});
  const pages=preview.locator("article.paper");
  await pages.first().locator(".staff svg").first().waitFor();
  // Ler a prova visível ao músico, sem reutilizar pagePlan ou o extrator de PDF.
  const paper=scope==="clarinete"?[792,612]:[210*72/25.4,297*72/25.4];
  const shown=await pages.evaluateAll(async(els,{anchors,paper})=>{
    await document.fonts.ready;
    await new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
    return els.map(page=>{
      const box=page.getBoundingClientRect();
      const ratio=paper[0]!/box.width;
      function center(el:Element) {
        const b=el.getBoundingClientRect();
        return {x:(b.left+b.width/2-box.left)*ratio,y:(b.top+b.height/2-box.top)*ratio};
      }
      const used: {name:string; rect:DOMRect}[]=[];
      function inspectWord(word:Element) {
        const rect=word.getBoundingClientRect();
        const name=word.textContent??"";
        if (!name || !rect.width || !rect.height || rect.left<box.left || rect.right>box.right ||
          rect.top<box.top || rect.bottom>box.bottom) throw new Error("Letra fora da prova. "+name);
        for (const {name:previous,rect:r} of used) {
          if (r.left<rect.right && rect.left<r.right && r.top<rect.bottom && rect.top<r.bottom)
            throw new Error("Sobreposição de "+name+" e "+previous+" na prova.");
        }
        used.push({name,rect});
        return {verse:Number(word.getAttribute("data-verse")),text:name,...center(word)};
      }
      const points=anchors.flatMap(({id,bar,staff,index})=>{
        const measure=page.querySelector<SVGRectElement>('[data-measure-id="'+bar+'"]');
        if (!measure) return [];
        const note=page.querySelector<SVGRectElement>('[data-event-id="'+id+'"]');
        if (!note) throw new Error("Compasso "+index+" sem a última nota.");
        const step=(measure.y.baseVal.value+50-note.y.baseVal.value-note.height.baseVal.value/2)/5;
        const words=[...page.querySelectorAll('[data-syllable="'+id+'"]')].map(inspectWord);
        return [{staff,index,step,...center(note),words}];
      });
      return {
        first:Number(page.getAttribute("data-first-bar")),last:Number(page.getAttribute("data-last-bar")),
        systems:[...page.querySelectorAll(".system")].map(s=>Number(s.getAttribute("data-bar"))),
        titles:[...page.querySelectorAll(".exercise-title")].map(el=>el.textContent),
        points,
      };
    });
  },{anchors,paper});
  const ranges={grade:[[1,4],[5,8]],folha:[[1,8]],clarinete:[[1,2],[3,6],[7,8]]};
  expect(shown.map(row=>[row.first,row.last])).toEqual(ranges[scope]);
  expect(shown.flatMap(row=>row.titles)).toEqual(titles);
  expect(shown.flatMap(row=>row.systems)).toEqual([1,3,5,7]);
  for (const row of shown) {
    const expected=anchors.filter(a=>a.index>=row.first && a.index<=row.last &&
      (scope==="grade" || a.staff===(scope==="folha"?0:1)));
    expect(row.points.map(p=>[p.staff,p.index])).toEqual(expected.map(a=>[a.staff,a.index]));
    for (const [i,point] of row.points.entries()) {
      // Mesmo Dó4 real. A flauta lê Dó4, o clarinete em Si bemol lê Ré4.
      expect(point.step).toBe(point.staff===0?-2:-1);
      expect(point.words.map(w=>w.verse)).toEqual([1,2]);
      expect(point.words.map(w=>w.text)).toEqual(expected[i]!.lyrics);
      expect(point.words[0]!.y).toBeLessThan(point.words[1]!.y);
    }
  }
  return {paper,pages:shown};
}

async function download(page:Page,kind:"PDF"|"Partes em ZIP") {
  const [file]=await Promise.all([
    page.waitForEvent("download",{timeout:35000}),button(page,"Baixar "+kind).click(),
  ]);
  const body=await readFile(await file.path());
  await dialog(page,"Exportar").waitFor({state:"hidden"});
  return {name:file.suggestedFilename(),body};
}

async function inspect(bytes:Uint8Array,proof:Awaited<ReturnType<typeof capture>>) {
  const pdf=await PDFDocument.load(bytes);
  expect(pdf.getPageCount()).toBe(proof.pages.length);
  return pdf.getPages().map(page=>{
    expect(page.getWidth()).toBeCloseTo(proof.paper[0]!,1);
    expect(page.getHeight()).toBeCloseTo(proof.paper[1]!,1);
    // Comparar comandos de desenho, sem incluir a hora de criação no cabeçalho.
    const layer=page.node.Contents();
    const streams=layer instanceof PDFArray?layer.asArray():[layer];
    expect(streams.length).toBeGreaterThan(0);
    return streams.map(ref=>{
      const stream=pdf.context.lookup(ref);
      if (!(stream instanceof PDFRawStream)) throw new Error("Página sem fluxo de desenho.");
      const bytes=stream.getContents();
      expect(bytes.length).toBeGreaterThan(0);
      return Buffer.from(bytes);
    });
  });
}

test("I06 · a prova individual governa grade, folha, clarinete escrito e ZIP da revisão 18",()=>scene(async page=>{
  await page.setViewportSize({width:1440,height:1000});
  const {p,anchors}=fixture();
  await openStored(page,p);
  await page.locator(".staff svg").first().waitFor();
  await mkdir("build/qa",{recursive:true});
  const panel=dialog(page,"Exportar");
  const documents=[];
  const standalone=new Map<string,Awaited<ReturnType<typeof inspect>>>();
  for (const scope of ["grade","folha","clarinete"] as const) {
    await button(page,"Exportar").first().click();
    expect(await panel.getByLabel("Exercício da exportação").inputValue()).toBe("-1");
    const part=scope==="grade"?"":p.score.parts[scope==="folha"?0:1]!.id;
    await panel.getByLabel("Escopo da exportação").selectOption(part);
    const proof=await capture(panel,scope,anchors);
    const {name,body}=await download(page,"PDF");
    expect(name).toMatch(/ · r18\.pdf$/);
    standalone.set(name,await inspect(body,proof));
    await writeFile(output+scope+".pdf",body);
    documents.push({name,scope,...proof});
    expect(await current(page)).toEqual(p);
  }
  expect(new Set(documents.map(d=>d.name)).size).toBe(3);
  await button(page,"Exportar").first().click();
  const zip=await download(page,"Partes em ZIP");
  expect(zip.name).toMatch(/ · partes · r18\.zip$/);
  const entries=unzipSync(zip.body);
  const parts=documents.filter(d=>d.scope!=="grade");
  expect(Object.keys(entries).sort()).toEqual(parts.map(d=>d.name).sort());
  for (const part of parts) {
    const pages=await inspect(entries[part.name]!,part);
    for (const [i,streams] of pages.entries()) {
      const direct=standalone.get(part.name)![i]!;
      expect(streams.length).toEqual(direct.length);
      expect(streams.every((bytes,j)=>bytes.equals(direct[j]!)),
        "Desenho diferente no ZIP de "+part.scope+", página "+(i+1)).toBe(true);
    }
  }
  expect(await current(page)).toEqual(p);
  await writeFile(output+"partes.zip",zip.body);
  await writeFile(output+"provas.json",JSON.stringify({revision:p.score.revision,zip:zip.name,documents},null,2)+"\n");
}),120000);
