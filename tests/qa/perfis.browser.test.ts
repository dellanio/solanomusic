import { afterAll, beforeAll, expect, test } from "vitest";
import { chromium, type Browser, type Page } from "playwright-core";
import { mkdir, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { readProject, writeProject, type Project } from "../../src/core/archive";
import { profile, catalog, checkRange } from "../../src/core/instruments/profile";
import { setHit } from "../../src/core/instruments/kit";
import { tabPitch } from "../../src/core/instruments/tab";
import { midiBytes } from "../../src/core/play/midi";
import { fraction } from "../../src/core/time";
import { defaults } from "../../src/web/edit";
import { createScore, locate } from "../../src/web/music";
import { writePosition } from "../../src/web/revision";
import { freezeExport, type Frozen } from "../../src/workers/export/frozen";
import plan from "../../tools/documentacao/catalogo.json";

const directory=resolve("build/qa/perfis-p0");
const editorURL=pathToFileURL(resolve("dist/index.html")).href;
const pressURL=pathToFileURL(resolve("build/press/index.html")).href;
const views=["written","concert"] as const;
type View=typeof views[number];
const lines={treble:30,bass:18,alto:24,tenor:22,percussion:30};
type Clef=keyof typeof lines;
type Anchor={id:string; measure:string; pitch:number; clef:Clef; kitStep:number|null; tab:string|null};
type Fixture={
  id:string;name:string;clef:Clef;lines:number;grand:boolean;offset:number;diatonic:number;
  pitches:[number,number,number,number];program:number|null;
};

// A referência fica fora do catálogo em execução. Uma alteração de uma altura,
// clave ou transposição exige uma revisão explícita da ficha correspondente.
function fixtures():Fixture[] {
  const text=readFileSync("docs/qa/perfis.md","utf8");
  const rows:Fixture[]=[];
  for (const line of text.split(/\r?\n/)) {
    const cells=line.split("|").map(cell=>cell.trim());
    const match=/^(.+) \(\x60([a-z0-9-]+)\x60\)$/.exec(cells[1] ?? "");
    if (!match) continue;
    const [,name,id]=match;
    const [offset,diatonic]=cells[3]!.split("/").map(Number);
    const [low,high,min,max]=cells[4]!.split(/\s*[/–]\s*/).map(Number);
    const clef=cells[2]!.startsWith("Sol") ? "treble" : cells[2]!.startsWith("Fá") ? "bass" :
      cells[2]!.startsWith("Dó na 3ª") ? "alto" : cells[2]!.startsWith("Percussão") ? "percussion" : null;
    if (!id || !name || !clef || ![low,high,min,max,offset,diatonic].every(Number.isInteger)) {
      throw new Error("Ficha incompleta para "+id);
    }
    rows.push({id,name,clef,lines:Number(/, (\d+)/.exec(cells[2]!)?.[1]),grand:cells[2]!.includes("dupla"),
      offset:offset!,diatonic:diatonic!,pitches:[min!,low!,high!,max!],
      program:clef==="percussion" ? null : Number(cells[5]!.split(" ")[0])});
  }
  return rows;
}
const cases=fixtures();

async function editAndReopen(row:Fixture) {
  const instrument=profile(row.id);
  const [absoluteLow,low,high,absoluteHigh]=row.pitches;
  expect(instrument).toMatchObject({name:row.name,clef:row.clef,lines:row.lines,low,high,absoluteLow,absoluteHigh,
    writtenOffset:row.offset,writtenDiatonic:row.diatonic});
  expect(instrument.grand ?? false).toBe(row.grand);
  expect(instrument.percussion ?? false).toBe(row.program===null);
  if (row.program!==null) expect(instrument.program).toBe(row.program);
  for (const outside of [absoluteLow-1,absoluteHigh+1]) expect(checkRange(instrument,outside)).toBe("outside");
  for (const pitch of row.pitches) {
    expect(checkRange(instrument,pitch)).toBe(pitch<low || pitch>high ? "warning" : "inside");
  }
  let project=createScore("Ficha "+row.id,row.id,1);
  const anchors:Anchor[]=[];
  for (const [quarter,pitch] of row.pitches.entries()) {
    const part=project.score.parts[0]!;
    const lower=row.grand && quarter<2;
    const measure=(lower ? part.staves![0]! : part).measures[0]!;
    const hit=instrument.kit?.find(item=>item.midi===pitch);
    if (instrument.percussion && !hit) throw new Error("O extremo não pertence ao mapa de golpes.");
    const voiceId=measure.voices[(hit?.voice ?? 1)-1]!.id;
    const start=fraction(quarter,4);
    const initial=structuredClone(project);
    const edited=writePosition(project,{voiceId,start,ids:[]},defaults,pitch);
    expect(project).toEqual(initial);
    project=edited.p;
    const {e}=locate(project,voiceId,start);
    if (e.kind!=="note") throw new Error("O editor não gerou a nota solicitada.");
    if (hit) setHit(instrument,e,hit.id);
    if (instrument.strings) {
      expect(e.tab,"Digitação ausente no extremo").toBeDefined();
      expect(tabPitch(instrument,e.tab!)).toBe(pitch);
    }
    expect(e.midi).toBe(pitch);
    anchors.push({id:e.id,measure:measure.id,pitch,clef:lower ? "bass" : row.clef,
      kitStep:hit ? 2*(hit.line-1+Math.floor((5-row.lines)/2)) : null,tab:e.tab ? String(e.tab.fret) : null});
  }
  expect(project.score.revision).toBe(4);
  const native=await writeProject(project);
  const result=await readProject(native);
  if(result.status!=="ok") throw new Error("Falha ao reabrir a edição nativa.");
  expect(result.project).toEqual(project);
  expect(result.project.instruments).toEqual([instrument]);
  return {project:result.project,anchors,nativeSize:native.byteLength};
}

// Com armadura de Dó real, os perfis P0 afinados usam na escrita Dó, Sol, Ré ou Lá.
// A distância entre espaços e linhas sucessivos é metade do espaçamento da pauta.
function targetStep(anchor:Anchor,offset:number) {
  if (anchor.kitStep!==null) return anchor.kitStep;
  const pitch=anchor.pitch+offset;
  return 7*(Math.floor(pitch/12)-1)+[0,0,1,1,2,3,3,4,4,5,5,6][pitch%12]!-lines[anchor.clef];
}

type Point={px:number;py:number;gap:number;step:number; x:number; y:number; tab:string|null; inPage:boolean};
type Snapshot={instrument:string; staves:number; notes:Point[]};
type PrintResult=Awaited<ReturnType<typeof window.solanoPrint>>;

// O mesmo observador mede o editor visível e a prova temporária no instante em
// que o serviço produz o PDF. As coordenadas no papel são em pontos a partir do topo.
async function sample({anchors,frozen}:{anchors:Anchor[];frozen?:Frozen})
:Promise<{svg:Snapshot;pdf?:PrintResult}> {
  let last:Snapshot|undefined;
  function inspect() {
    const paper=document.querySelector<HTMLElement>(".paper");
    if (!paper) return;
    const page=paper.getBoundingClientRect();
    const k=(210*72/25.4)/page.width;
    const notes:Point[]=[];
    for (const a of anchors) {
      const rect=paper.querySelector<SVGRectElement>('[data-event-id="'+a.id+'"]');
      const bar=paper.querySelector<SVGRectElement>('[data-measure-id="'+a.measure+'"]');
      if (!rect || !bar || !rect.getBoundingClientRect().width) return;
      const box=rect.getBoundingClientRect();
      const x=box.x+box.width/2, y=box.y+box.height/2;
      // Os retângulos de seleção da pauta reservam 50 unidades sobre a linha inferior.
      // A distância entre duas linhas é de 10 unidades no SVG sem escala.
      const bottom=bar.y.baseVal.value+50;
      const tab=paper.querySelector('[data-tab-event="'+a.id+'"]')?.textContent ?? null;
      notes.push({px:x,py:y,gap:box.height/2,step:(bottom-rect.y.baseVal.value-rect.height.baseVal.value/2)/5,
        x:(x-page.x)*k,y:(y-page.y)*k,tab,inPage:x>=page.left && x<=page.right && y>=page.top && y<=page.bottom});
    }
    last={instrument:paper.querySelector(".instrument")?.textContent?.trim() ?? "",
      staves:paper.querySelectorAll(".staff svg").length, notes};
  }
  await document.fonts.ready;
  let pdf:PrintResult|undefined;
  if (frozen) {
    const observer=new MutationObserver(inspect);
    observer.observe(document.body,{subtree:true,childList:true,attributes:true});
    try {
      pdf=await window.solanoPrint({frozen,ids:[frozen.project.score.parts[0]!.id]});
    } finally {
      observer.disconnect();
    }
  } else inspect();
  if (!last) throw new Error("Faltou a geometria de um ataque no desenho.");
  return pdf ? {svg:last,pdf} : {svg:last};
}

const run=crypto.randomUUID();
let browser:Browser;
let press:Page;
const options={offline:true,serviceWorkers:"block" as const,viewport:{width:1440,height:1080}};
beforeAll(async()=>{
  await mkdir(directory,{recursive:true});
  await writeFile(resolve(directory,"casos.json"),JSON.stringify({run,cases}));
  expect(cases).toHaveLength(66);
  expect(cases.map(c=>c.id).sort()).toEqual(catalog.map(p=>p.id).sort());
  const planned=plan.filter(group=>group.prioridade==="P0").flatMap(group=>group.candidatos);
  expect(cases.map(c=>c.name).sort()).toEqual(planned.sort());
  browser=await chromium.launch(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {channel:"chrome"});
  press=await browser.newPage(options);
  await press.goto(pressURL);
  await press.waitForFunction(()=>typeof window.solanoPrint==="function");
},60000);
afterAll(async()=>{ await browser?.close(); });

async function editorProof(project:Project,anchors:Anchor[],image:string) {
  const page=await browser.newPage(options);
  page.setDefaultTimeout(8000);
  const errors:string[]=[];
  page.on("pageerror",error=>errors.push(error.message));
  try {
    await page.addInitScript(p=>{
      localStorage.setItem("solano:atual",p.score.id);
      localStorage.setItem("solano:obra:"+p.score.id,JSON.stringify({project:p,updated:Date.now()}));
    },project);
    await page.goto(editorURL);
    await page.locator('[data-event-id="'+anchors[3]!.id+'"]').first().waitFor({state:"attached"});
    await page.evaluate(()=>document.fonts.ready.then(()=>undefined));
    const result=await page.evaluate(sample,{anchors});
    await page.screenshot({path:image,animations:"disabled",scale:"css"});
    expect(errors).toEqual([]);
    return result.svg;
  } finally { await page.close(); }
}

function checkVisual(svg:Snapshot,row:Fixture,anchors:Anchor[],view:View) {
  const offset=view==="written" ? row.offset : 0;
  expect(svg.instrument).toBe(row.name+(view==="concert" ? " · som real" : ""));
  expect(svg.staves).toBe(row.grand ? 2 : 1);
  expect(svg.notes.map(n=>n.step)).toEqual(anchors.map(a=>targetStep(a,offset)));
  expect(svg.notes.map(n=>n.tab)).toEqual(anchors.map(a=>a.tab));
  expect(svg.notes.every(n=>n.inPage)).toBe(true);
}

test.each(cases)("SM-36 $id · edição, arquivo, tela, prova, PDF e MIDI", async row=>{
  const {project,anchors,nativeSize}=await editAndReopen(row);
  const output=resolve(directory,row.id);
  const music=midiBytes(project);
  await writeFile(output+".mid",music);
  const results:Partial<Record<View,{screen:Snapshot;paper:Snapshot}>>={};
  const issues:string[]=[];
  for (const view of views) {
    const current={...project,layouts:{...project.layouts,view}};
    try {
      expect(Buffer.from(midiBytes(current)).equals(music)).toBe(true);
      const frozen=freezeExport(current,{format:"pdf",partId:project.score.parts[0]!.id});
      const screen=await editorProof(current,anchors,output+"-"+view+".png");
      const {svg:paper,pdf}=await press.evaluate(sample,{anchors,frozen});
      if (!pdf || pdf.mime!=="application/pdf" || !pdf.content) throw new Error("A saída não contém um PDF.");
      await writeFile(output+"-"+view+".pdf",Buffer.from(pdf.content,"base64"));
      results[view]={screen,paper};
      checkVisual(screen,row,anchors,view);
      checkVisual(paper,row,anchors,view);
    } catch (error) {
      issues.push(view+" · "+(error instanceof Error ? error.message : "Falha no desenho."));
    }
  }
  const written=anchors.map(n=>n.kitStep===null ? n.pitch+row.offset : n.pitch);
  await writeFile(output+".json",JSON.stringify({run,id:row.id,nativeSize,revision:project.score.revision,
    midiSize:music.byteLength,written,results,issues}));
  expect(issues).toEqual([]);
},90000);
