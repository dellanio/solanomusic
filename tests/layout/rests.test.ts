import { expect, test } from "vitest";
import { parseProject, readProject, writeProject, type Project } from "../../src/core/archive";
import { createScore, writeAt } from "../../src/web/music";
import { applyOverride, pagePlan, type SystemRow } from "../../src/layout/part";
import * as layout from "../../src/layout/part";

function collapse(p: Project, id?: string) {
  const options = {multiRest:true, align:"justify", columns:4} as const;
  applyOverride(p,id,options);
}
type Span = {index:number; length:number};
function proof(p: Project, id?: string) {
  const fn=(layout as unknown as {proofPlan:(p:Project,id?:string)=>SystemRow[][]}).proofPlan;
  return fn(p,id);
}
function slots(p:Project,id?:string) {
  const rows=proof(p,id).flat() as Array<SystemRow & {slots?:Span[]}>;
  return rows.flatMap(row=>row.slots ?? row.measures.map((_,i)=>({index:i+row.start,length:1})));
}

test("SM-50 · a parte em silêncio condensa na prova sem alterar a edição, o som ou a grade",async()=>{
  const p=createScore("Pausas longas",["flute","clarinet"],10);
  const [fl,cl]=p.score.parts;
  writeAt(fl!.measures[3]!.voices[0]!,[0,1],[1,4],67);
  writeAt(cl!.measures[0]!.voices[0]!,[0,1],[1,4],60);
  writeAt(cl!.measures[9]!.voices[0]!,[0,1],[1,4],60);
  const prior=structuredClone(p);
  collapse(p,cl!.id);
  expect(slots(p,cl!.id)).toEqual([{index:0,length:1},{index:1,length:8},{index:9,length:1}]);
  expect(proof(p,cl!.id).flat()[0]!.staves[0]!.measures).toHaveLength(3);
  expect(pagePlan(p,4,cl!.id).flat().flatMap(row=>row.staves[0]!.measures)).toHaveLength(10);
  expect(proof(p).flat().flatMap(row=>row.measures)).toHaveLength(10);
  expect(slots(p)).toHaveLength(10);
  expect(p.score).toEqual(prior.score);
  expect(await readProject(await writeProject(p))).toEqual({status:"ok",project:p});
  applyOverride(p,cl!.id,null);
  expect(p).toEqual(prior);
});

test("SM-50 · não ocultar sinais, mudança de métrica ou repetições dentro das pausas",()=>{
  const p=createScore("Limites",["flute","clarinet"],32);
  const [fl,cl]=p.score.parts;
  const m=cl!.measures;
  const items=fl!.measures;
  m[2]!.key="F";
  items[5]!.bpm=110;
  m[8]!.rehearsal="B";
  m[11]!.bar="repeatStart";
  m[14]!.bar="repeatEnd";
  m[17]!.voices[1]!.events[0]!.marks=["fermata"];
  m[20]!.voices[0]!.events[0]!.text="Respirar";
  m[23]!.clef="bass";
  for (const bar of [items[26]!,m[26]!]) bar.meter=[2,2];
  p.layouts.breaks.push(items[29]!.id);
  collapse(p,cl!.id);
  const result=slots(p,cl!.id);
  for (const edge of [2,5,8,11,14,17,20,23,26]) {
    expect(result.find(s=>s.index===edge),String(edge+1)).toEqual({index:edge,length:1});
  }
  expect(result.some(s=>s.index===29)).toBe(true);
  expect(result.flatMap(s=>Array.from({length:s.length},(_,i)=>i+s.index))).toEqual(m.map((_,i)=>i));
});

test("SM-50 · pausas de piano conferem as duas mãos, o texto e as quebras manuais",()=>{
  const p=createScore("Duas mãos","piano",12);
  const part=p.score.parts[0]!;
  writeAt(part.staves![0]!.measures[6]!.voices[2]!,[0,1],[1,4],41);
  collapse(p);
  applyOverride(p,undefined,{pageBreaks:[part.measures[3]!.id],systemBreaks:[part.measures[9]!.id]});
  const pages=proof(p);
  expect(pages).toHaveLength(2);
  expect(pages[1]![0]!.start).toBe(3);
  expect(pages.flat().map(row=>row.start)).toContain(9);
  expect(pages.flat().every(row=>row.staves.length===2)).toBe(true);
  expect(slots(p).map(s=>s.length)).toEqual([3,3,1,2,3]);
});

test("SM-50 · a pauta oculta por estar vazia nunca encobre a batuta de ensaio ou a indicação de tempo",()=>{
  const p=createScore("Ensaio",["flute","piano"],4);
  writeAt(p.score.parts[0]!.measures[0]!.voices[0]!,[0,1],[1,4],67);
  p.score.parts[1]!.measures[2]!.rehearsal="Cena 2";
  applyOverride(p,undefined,{hideEmpty:true});
  expect(pagePlan(p,4)[0]![0]!.staves).toHaveLength(3);
  delete p.score.parts[1]!.measures[2]!.rehearsal;
  p.score.parts[1]!.measures[2]!.tempoTo=76;
  expect(pagePlan(p,4)[0]![0]!.staves).toHaveLength(3);
  delete p.score.parts[1]!.measures[2]!.tempoTo;
  expect(pagePlan(p,4)[0]![0]!.staves).toHaveLength(1);
});

test("SM-50 · o arquivo rejeita alinhamento arbitrário e valores de pausa falsos",()=>{
  const p=createScore("Preferências","clarinet",1);
  for (const options of [{align:"stretch"},{multiRest:"false"},{align:7}])
    expect(()=>parseProject({...p,layouts:{...p.layouts,overrides:[options]}})).toThrow();
});
