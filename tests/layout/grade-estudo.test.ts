import { expect,test } from "vitest";
import { parseProject,readProject,writeProject } from "../../src/core/archive";
import { createScore,writeAt } from "../../src/web/music";
import { pagePlan,proofPlan,partView,applyOverride } from "../../src/layout/part";
import { freezeExport } from "../../src/workers/export/frozen";
import { isolateExercise } from "../../src/core/exercises";

test("SM-50 · uma grade de estudo mantém ordem, piano e eventos sem afetar a vista de edição",async()=>{
  const p=createScore("Ensaio",["flute","piano","clarinet"],6);
  const [fl,pi,cl]=p.score.parts;
  const v=pi!.measures[0]!.voices[0]!;
  writeAt(v,[0,1],[1,4],60);
  p.layouts.breaks.push(fl!.measures[4]!.id);
  const original=structuredClone(p.score);
  applyOverride(p,undefined,{columns:3,...{studyParts:[cl!.id,pi!.id]}});
  const names=(rows:ReturnType<typeof proofPlan>)=>rows[0]![0]!.staves.map(s=>s.partId);
  expect(names(proofPlan(p))).toEqual([pi!.id,pi!.id,cl!.id]);
  expect(names(pagePlan(p,4))).toEqual([fl!.id,pi!.id,pi!.id,cl!.id]);
  expect(names(proofPlan(p,fl!.id))).toEqual([fl!.id]);
  expect(names(proofPlan(isolateExercise(p,1)))).toEqual([pi!.id,pi!.id,cl!.id]);
  expect(parseProject(partView(p,fl!.id)).score.parts).toEqual([fl]);
  expect(p.score).toEqual(original);
  expect(await readProject(await writeProject(p))).toEqual({status:"ok",project:p});
  const snapshot=freezeExport(p,{format:"pdf"},4);
  applyOverride(p,undefined,null);
  expect(names(proofPlan(snapshot.project))).toEqual([pi!.id,pi!.id,cl!.id]);
  expect(names(proofPlan(p))).toHaveLength(4);
});

test("SM-50 · a lista da grade exige partes existentes, distintas e pelo menos um instrumento",()=>{
  const p=createScore("Conjunto",["flute","clarinet"],2);
  const id=p.score.parts[0]!.id;
  const input=(item:object)=>({...p,layouts:{...p.layouts,overrides:[item]}});
  expect(parseProject(input({studyParts:[id]}))).toMatchObject({layouts:{overrides:[{studyParts:[id]}]}});
  for(const studyParts of [[],["outra"],[id,id]])
    expect(()=>parseProject(input({studyParts}))).toThrow();
  expect(()=>parseProject(input({studyParts:[id],partId:id}))).toThrow();
});
