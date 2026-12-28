import { mkdir, writeFile } from "node:fs/promises";
import { expect, test } from "vitest";
import { unzipSync } from "fflate";
import { PDFDocument } from "pdf-lib";
import { createScore, writeAt } from "../../src/web/music";
import { applyOverride, pagePlan } from "../../src/layout/part";
import type { ExportRequest, Rendered } from "../../src/api/jobs/contracts";
import type { Project } from "../../src/core/archive";
import { parseProject } from "../../src/core/archive";

type Press=(p:Project,request:ExportRequest,signal:AbortSignal)=>Promise<Rendered>;
const adapter=import.meta.glob<{printRevision:Press}>("../../src/api/jobs/press.ts",{eager:true});
const render=adapter["../../src/api/jobs/press.ts"]?.printRevision;

function duet() {
  const p=createScore("Dois sopros & duas estrofes",["flute","clarinet"],8);
  const clarinet=p.score.parts[1]!;
  for (const part of p.score.parts) for (const [i,m] of part.measures.entries()) {
    const voice=m.voices[0]!;
    writeAt(voice,[0,1],[1,4],60);
    const event=voice.events[0]!;
    if (event.kind!=="note") throw new Error("Falta a nota de controle");
    if (i===0 || i===4) {event.lyrics=["Luz","Cor"];event.chord="C";}
  }
  applyOverride(p,clarinet.id,{pageBreaks:[clarinet.measures[4]!.id],paper:"Carta",landscape:true});
  return parseProject(p);
}
function order(p:Project,parts:string[]=[]):ExportRequest {
  return {scoreId:p.score.id,revisionId:18,operationId:crypto.randomUUID(),format:"pdf",parts,options:{view:"written"}};
}

test("I06 fila entrega grade e partes com nomes únicos, letra e quebras independentes",async()=>{
  expect(render).toBeTypeOf("function");
  const p=duet();
  const ids=p.score.parts.map(part=>part.id);
  const original=structuredClone(p);
  const signal=new AbortController().signal;
  const score=await render!(p,order(p),signal);
  expect(score.mime).toBe("application/pdf");
  expect(score.name).toMatch(/grade.*r18\.pdf/);
  expect((await PDFDocument.load(score.bytes)).getPageCount()).toBe(pagePlan(p,4).length);
  const bundle=await render!(p,order(p,ids),signal);
  expect(bundle.mime).toBe("application/zip");
  expect(bundle.name).toMatch(/partes.*r18\.zip/);
  const files=unzipSync(bundle.bytes);
  const names=Object.keys(files).sort();
  expect(names).toHaveLength(2);
  await mkdir("build/qa",{recursive:true});
  await writeFile("build/qa/grade.pdf",score.bytes);
  for (const [i,name] of names.entries()) {
    expect(name).toMatch(/^Dois sopros.*0[12] .*r18\.pdf$/);
    const doc=await PDFDocument.load(files[name]!);
    expect(doc.getPageCount()).toBe(pagePlan(p,4,ids[i]).length);
    expect(doc.getPageCount()).toBe(i===1?2:1);
    expect(doc.getPage(0).getWidth()).toBeCloseTo(i===1?792:595.28,1);
    await writeFile("build/qa/"+(i===1?"clarinete":"flauta")+".pdf",files[name]!);
  }
  expect(p).toEqual(original);
},100000);

test("SM-52 não inicia o navegador para um resultado cancelado ou parte alheia",async()=>{
  expect(render).toBeTypeOf("function");
  const p=duet();
  const controller=new AbortController();
  controller.abort();
  await expect(render!(p,order(p),controller.signal)).rejects.toMatchObject({name:"AbortError"});
  await expect(render!(p,order(p,["ausente"]),new AbortController().signal)).rejects.toThrow(/parte/i);
});

test("SM-19 a prova vetorial permite elisão, pestana e mudança de referência",async()=>{
  const p=createScore("Corda e voz","guitar",2);
  const ms=p.score.parts[0]!.measures;
  ms[0]!.startNumber=37;
  ms[0]!.bpm=84;
  for (const [i,m] of ms.entries()) {
    const v=m.voices[0]!;
    writeAt(v,[0,1],[1,4],64);
    const note=v.events[0]!;
    if (note.kind!=="note") throw new Error("Falta a nota de controle");
    note.lyrics=i ? ["_","_"] : ["Vai‿o","Vem"];
    if (!i) {
      note.chord="Bm/F#";
      note.diagram={strings:[64,59,55,50,45,40],capo:0,firstFret:1,
        frets:[2,3,4,4,2,2],fingers:[1,2,4,3,1,1],barre:{from:1,to:6,fret:2,finger:1}};
    }
  }
  const score=await render!(parseProject(p),order(p),new AbortController().signal);
  expect((await PDFDocument.load(score.bytes)).getPageCount()).toBe(1);
  await mkdir("build/qa",{recursive:true});
  await writeFile("build/qa/corda-voz.pdf",score.bytes);
},60000);

test("SM-40 a impressão inclui a cabeça da unidade pontuada e a curva indicada", async () => {
  const p = createScore("Andamento de ensaio", "flute", 2);
  Object.assign(p.score.parts[0]!.measures[0]!, {bpm:80,tempoUnit:[3,8],tempoTo:60});
  const doc = await render!(parseProject(p), order(p), new AbortController().signal);
  expect((await PDFDocument.load(doc.bytes)).getPageCount()).toBe(1);
  await mkdir("build/qa", {recursive:true});
  await writeFile("build/qa/andamento.pdf",doc.bytes);
}, 60000);
