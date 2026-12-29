import { expect, test } from "vitest";
import { parseProject, readProject, writeProject, type Project } from "../../src/core/archive";
import { timeline } from "../../src/core/play/timeline";
import { staffs } from "../../src/core/model";
import type { Fraction } from "../../src/core/time";
import { createScore, writeAt } from "../../src/web/music";

type Plan = {
  fragments: {index:number;start:Fraction;duration:Fraction}[];
  conflicts: {index:number;id:string}[];
  extraBars:number;
};
type Work = {
  previewSpan(p:Project,voice:string,at:Fraction,len:Fraction,resize?:boolean):Plan;
  writeSpan(p:Project,plan:Plan,midi:number|null,replace?:boolean):{project:Project;ids:string[]};
};
const api=import.meta.glob<Work>("../../src/core/overbar.ts",{eager:true})["../../src/core/overbar.ts"];
function setup(bars=2) {
  expect(api?.previewSpan).toBeTypeOf("function");
  const p=createScore("Ligadura de teste",["flute","piano"],bars);
  const [a,b]=p.score.parts[0]!.measures;
  return {p,a:a!,b:b!,v:a!.voices[1]!,...api!};
}

test("SM-16 no quarto tempo a mínima se reparte em semínimas com um único ataque de dois tempos",async()=>{
  const {p,v,previewSpan,writeSpan}=setup();
  const before=structuredClone(p);
  const plan=previewSpan(p,v.id,[3,4],[1,2]);
  expect(plan.fragments).toEqual([
    {index:0,start:[3,4],duration:[1,4]},
    {index:1,start:[0,1],duration:[1,4]},
  ]);
  expect(plan.conflicts).toEqual([]);
  expect(p).toEqual(before);
  const {project:next,ids}=writeSpan(p,plan,60);
  expect(ids).toHaveLength(2);
  expect(p).toEqual(before);
  const [bar1,bar2]=next.score.parts[0]!.measures;
  expect(bar1!.voices[1]!.events[1]).toMatchObject({id:ids[0],marks:["tie"],duration:[1,4]});
  expect(bar2!.voices[1]!.events[0]).toMatchObject({id:ids[1],duration:[1,4]});
  expect(bar1!.voices[0]).toEqual(before.score.parts[0]!.measures[0]!.voices[0]);
  expect(next.score.parts[1]).toEqual(before.score.parts[1]);
  expect(next.score.revision).toBe(before.score.revision+1);
  expect(timeline(next).tracks[0]!.voices.flat()).toMatchObject([{midi:60,start:2880,end:4800}]);
  expect(await readProject(await writeProject(next))).toEqual({status:"ok",project:next});
});

test("SM-16 a prévia mostra todas as notas ocupadas e exige substituição explícita na mesma revisão",()=>{
  const {p,v,b,previewSpan,writeSpan}=setup();
  const id=writeAt(b.voices[1]!,[0,1],[1,4],62);
  const id2=writeAt(b.voices[1]!,[1,4],[1,4],63);
  const original=structuredClone(p);
  const plan=previewSpan(p,v.id,[3,4],[3,4]);
  expect(plan.conflicts.map(item=>item.id)).toEqual([id,id2]);
  expect(()=>writeSpan(p,plan,60)).toThrow(/confirm|substitu/i);
  expect(p).toEqual(original);
  const changed=structuredClone(p);
  changed.score.revision++;
  expect(()=>writeSpan(changed,plan,60,true)).toThrow(/revisão|prévia/i);
  const {project}=writeSpan(p,plan,60,true);
  expect(timeline(project).tracks[0]!.voices.flat()).toMatchObject([{midi:60,start:2880,end:5760}]);
  expect(p).toEqual(original);
});

test("SM-16 não corta grupos, notas parciais nem anotações de outra pausa em silêncio",()=>{
  const {p,v,b,previewSpan}=setup();
  const e=b.voices[1]!.events[0]!;
  e.text="Referência";
  expect(()=>previewSpan(p,v.id,[3,4],[1,2])).toThrow(/anotaç|indicaç/i);
  delete e.text;
  e.tuplet="trio";
  expect(()=>previewSpan(p,v.id,[3,4],[1,2])).toThrow(/quiáltera/i);
  delete e.tuplet;
  writeAt(b.voices[1]!,[0,1],[1,2],55);
  expect(()=>previewSpan(p,v.id,[3,4],[1,2])).toThrow(/parcial|cortar/i);
});

test("SM-16 prolonga acorde sem repetir letra nem ornamentos e acrescenta barras nas duas mãos",()=>{
  const {p,a,v,previewSpan,writeSpan}=setup(1);
  const id=writeAt(v,[3,4],[1,4],60);
  Object.assign(v.events[1]!,{lyrics:["Lá"],chord:"C",extra:[64],grace:[59]});
  for(const s of staffs(p.score))s.measures[0]!.bar="end";
  const plan=previewSpan(p,v.id,[3,4],[2,1],true);
  expect(plan.extraBars).toBe(2);
  const {project:q}=writeSpan(p,plan,60);
  for(const s of staffs(q.score)){
    expect(s.measures).toHaveLength(3);
    expect(s.measures[2]!.bar).toBe("end");
    expect(s.measures[0]!.bar).not.toBe("end");
  }
  expect(a.bar).toBe("end");
  const line=q.score.parts[0]!.measures.map(m=>m.voices[1]!.events.find(event=>event.kind==="note")!);
  expect(line[0]).toMatchObject({id,lyrics:["Lá"],chord:"C",grace:[59]});
  expect(line.slice(1).every(e=>e.extra?.[0]===64 && !e.lyrics && !e.chord && !e.grace)).toBe(true);
  expect(parseProject(q)).toEqual(q);
});

test("SM-16 as pausas atravessam barras sem ligadura e preservam o início anotado",()=>{
  const {p,v,previewSpan,writeSpan}=setup();
  const plan=previewSpan(p,v.id,[3,4],[1,2]);
  const {project}=writeSpan(p,plan,null);
  expect(timeline(project).tracks[0]!.voices).toEqual([]);
  expect(project.score.parts[0]!.measures.flatMap(m=>m.voices[1]!.events).every(e=>!e.marks?.includes("tie"))).toBe(true);
});
