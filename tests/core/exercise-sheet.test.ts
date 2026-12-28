import { expect, test } from "vitest";
import { unzipSync } from "fflate";
import { parseProject, readProject, writeProject, type Project } from "../../src/core/archive";
import { staffs } from "../../src/core/model";
import { createFromPreset } from "../../src/web/library/newScore";
import { appendExercise, createScore, demo, duplicate, reorder, writeAt } from "../../src/web/music";
import { applyOverride, pagePlan, partView } from "../../src/layout/part";
import { freezeExport, renderArtifact } from "../../src/workers/export/artifact";
import { previewMeasures } from "../../src/core/measures";

type API={
  copyExercise:(p:Project,source:Project,first:number,last:number,title:string)=>void;
  isolateExercise:(p:Project,index:number)=>Project;
};
const api=import.meta.glob<API>("../../src/core/exercises.ts",{eager:true})["../../src/core/exercises.ts"];

function sheet(instrument="flute") {
  const data=new FormData();
  data.set("instrument",instrument);
  data.set("sheet","on");
  const p=createFromPreset(data);
  p.layouts.blocks!.forEach((b,i)=>b.title="Trecho "+(i+1));
  for(const s of staffs(p.score)) for(const [n,m] of s.measures.entries()){
    writeAt(m.voices[0]!,[0,1],[1,4],60+n);
  }
  return p;
}

test("SM-20 ordem estável na pauta dupla, identificação, duplicação e volta do arquivo",async()=>{
  const p=sheet("piano");
  const original=structuredClone(p);
  const last=p.layouts.blocks![3]!.id;
  reorder(p,3,0);
  expect(p.layouts.blocks!.map(b=>b.title)).toEqual(["Trecho 4","Trecho 1","Trecho 2","Trecho 3"]);
  expect(p.layouts.blocks![0]!.id).toBe(last);
  for(const [n,s] of staffs(p.score).entries())
    expect(s.measures[0]).toEqual(staffs(original.score)[n]!.measures[6]);
  duplicate(p,0);
  expect(p.layouts.blocks![1]!.id).not.toBe(last);
  expect(p.layouts.blocks![1]!.title).toBe("Trecho 4");
  for(const s of staffs(p.score)){
    const [old,copy]=[s.measures[0]!,s.measures[2]!];
    expect(old.id).not.toBe(copy.id);
    expect(old.voices[0]!.id).not.toBe(copy.voices[0]!.id);
    expect(old.voices[0]!.events[0]!.id).not.toBe(copy.voices[0]!.events[0]!.id);
  }
  appendExercise(p,p.score.parts[0]!.id);
  expect(p.layouts.blocks).toHaveLength(6);
  expect(new Set(p.layouts.blocks!.map(b=>b.id)).size).toBe(6);
  expect(pagePlan(p,4)[0]![0]!.group).toBe(0);
  expect(await readProject(await writeProject(p))).toEqual({status:"ok",project:p});
});

test("SM-20 o recorte herda a notação, mantém os identificadores e filtra as quebras de cada parte",()=>{
  expect(api).toBeDefined();
  const p=sheet("duet");
  const part=p.score.parts[1]!;
  applyOverride(p,part.id,{paper:"Carta",systemBreaks:[1,3,7].map(i=>part.measures[i]!.id)});
  const original=structuredClone(p);
  const isolated=api!.isolateExercise(p,1);
  expect(parseProject(isolated)).toEqual(isolated);
  expect(isolated.score.title).toBe("Trecho 2");
  expect(isolated.layouts.blocks).toEqual([p.layouts.blocks![1]]);
  expect(isolated.layouts.overrides?.[0]).toMatchObject({paper:"Carta",systemBreaks:[part.measures[3]!.id]});
  expect(partView(isolated,part.id).score.parts[0]!.measures.map(m=>m.id)).toEqual(part.measures.slice(2,4).map(m=>m.id));
  expect(p).toEqual(original);
  expect(()=>api!.isolateExercise(p,5)).toThrow(/exercício/i);
});

test("SM-20 copiar um intervalo de outra obra materializa o contexto, registra origem e não partilha eventos",()=>{
  expect(api).toBeDefined();
  const source=createScore("Oficina","flute",5), target=sheet();
  const m=source.score.parts[0]!.measures;
  source.score.revision=7;
  Object.assign(m[0]!,{key:"G",bpm:60,tempoUnit:[3,8],tempoTo:90});
  writeAt(m[1]!.voices[0]!,[0,1],[1,4],64);
  const original=structuredClone(source);
  api!.copyExercise(target,source,1,2,"Variação");
  expect(target.layouts.blocks!.at(-1)).toMatchObject({title:"Variação",
    origin:{scoreId:source.score.id,revision:7,first:2,last:3}});
  const first=target.score.parts[0]!.measures[8]!;
  expect(first).toMatchObject({key:"G",bpm:90,tempoUnit:[3,8]});
  expect(first).not.toHaveProperty("tempoTo");
  expect(first.voices[0]!.events[0]).toMatchObject({kind:"note",midi:64});
  expect(first.voices[0]!.events[0]!.id).not.toBe(m[1]!.voices[0]!.events[0]!.id);
  first.voices[0]!.events[0]!.text="Só na cópia";
  expect(source).toEqual(original);
  expect(parseProject(target)).toEqual(target);
  const before=structuredClone(target);
  expect(()=>api!.copyExercise(target,createScore("Outra","piano",2),0,1,"Piano")).toThrow(/instrument|formaç|pauta/i);
  expect(()=>api!.copyExercise(target,target,1,3,"Mistura")).toThrow(/exercício/i);
  expect(target).toEqual(before);
});

test("SM-20 editar o início dentro do trecho não troca sua identidade nem a fórmula do seguinte",()=>{
  const p=sheet();
  const before=p.layouts.blocks!;
  const result=previewMeasures(p,2,{kind:"insert",side:"before",count:1}).project;
  expect(result.layouts.blocks).toEqual(before);
  expect(result.layouts.breaks[1]).toBe(result.score.parts[0]!.measures[2]!.id);
  expect(result.layouts.breaks[2]).toBe(result.score.parts[0]!.measures[5]!.id);
  expect(()=>previewMeasures(p,1,{kind:"move",to:2})).toThrow(/exercício/i);
});

test("SM-20 dois compassos por MXL e projeto inteiro no .solano da mesma revisão",async()=>{
  const p=sheet();
  const outputs=["mxl","solano"].map(format=>freezeExport(p,{format:format as "mxl"|"solano"}));
  reorder(p,3,0);
  const [zip,source]=await Promise.all(outputs.map(renderArtifact));
  expect(Object.keys(unzipSync(zip!.bytes)).filter(n=>n.endsWith(".mxl"))).toHaveLength(4);
  const saved=await readProject(source!.bytes);
  expect(saved.status).toBe("ok");
  if (saved.status==="ok") expect(saved.project.layouts.blocks!.map(b=>b.title)).toEqual([
    "Trecho 1","Trecho 2","Trecho 3","Trecho 4",
  ]);
});

test("SM-20 a demonstração sem metadados continua abrindo e aceita a primeira cópia",()=>{
  const p=demo();
  expect(p.layouts.blocks).toBeUndefined();
  duplicate(p,1);
  expect(p.layouts.blocks).toHaveLength(4);
  expect(parseProject(p)).toEqual(p);
});
