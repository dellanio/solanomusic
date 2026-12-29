import { expect,test } from "vitest";
import { parseProject,type Project } from "../../src/core/archive";
import { copyRegion } from "../../src/core/region";
import { createScore, writeAt } from "../../src/web/music";
import { sum } from "../../src/core/time";
import { type Voice } from "../../src/core/model";

type Group={actual:number;normal:number;unit:number};
type Notation={
  setTuplet:(v:Voice,start:readonly[number,number],ratio:Group)=>string[];
  setBeam:(p:Project,ids:string[],mode:"join"|"break"|"auto")=>void;
};
const api=import.meta.glob<Notation>("../../src/core/groups.ts",{eager:true})["../../src/core/groups.ts"];
const ratio={actual:5,normal:4,unit:16};

test("SM-17 cinco semicolcheias no tempo de quatro cabem no segundo tempo com pausas e cópia completa",()=>{
  const p=createScore("Quintina",["flute","clarinet"],1);
  const v=p.score.parts[0]!.measures[0]!.voices[0]!,to=p.score.parts[1]!.measures[0]!.voices[0]!;
  expect(api?.setTuplet).toBeTypeOf("function");
  const ids=api!.setTuplet(v,[1,4],ratio);
  expect(ids).toHaveLength(5);
  expect(v.events.slice(1,6).every(e=>e.kind==="rest"&&e.duration.join("/")==="1/20")).toBe(true);
  expect(sum(v.events.map(e=>e.duration))).toEqual([1,1]);
  const target={voiceId:to.id,start:[1,4] as const};
  expect(()=>copyRegion(p.score,ids.slice(0,3),target)).toThrow(/complet/i);
  const score=copyRegion(p.score,ids,target);
  const copied=score.parts[1]!.measures[0]!.voices[0]!.events;
  expect(copied[1]).toMatchObject({ratio,duration:[1,20]});
  expect(copied[1]!.tuplet).not.toBe(v.events[1]!.tuplet);
  expect(parseProject({...p,score}).score).toEqual(score);
});
test("SM-17 um ataque de referência ocupa apenas o primeiro membro, sem multiplicar letra ou cifra",()=>{
  const p=createScore("Linha","flute",1);
  const v=p.score.parts[0]!.measures[0]!.voices[0]!;
  const id=writeAt(v,[0,1],[1,4],60);
  Object.assign(v.events[0]!,{lyrics:["Luz"],chord:"C"});
  expect(api?.setTuplet).toBeTypeOf("function");
  api!.setTuplet(v,[0,1],ratio);
  expect(v.events[0]).toMatchObject({id,lyrics:["Luz"],chord:"C",duration:[1,20]});
  expect(v.events.filter(e=>e.kind==="note")).toHaveLength(1);
  expect(()=>api!.setTuplet(v,[0,1],ratio)).toThrow(/grupo|quiáltera/i);
  for(const invalid of [{...ratio,normal:0},{...ratio,unit:3},{...ratio,actual:1}]){
    expect(()=>api!.setTuplet(v,[1,4],invalid)).toThrow();
  }
  const bad=structuredClone(p);
  bad.score.parts[0]!.measures[0]!.voices[0]!.events[2]!.tuplet="outro";
  expect(()=>parseProject(bad)).toThrow(/grupo|quiáltera/i);
});
test("SM-17 unir e separar barras à esquerda não altera durações e o automático restaura o projeto",()=>{
  const p=createScore("Barras","flute",1);
  const v=p.score.parts[0]!.measures[0]!.voices[0]!;
  const ids=[0,1,2].map(n=>writeAt(v,[n,8],[1,8],60));
  const before=structuredClone(p);
  expect(api?.setBeam).toBeTypeOf("function");
  api!.setBeam(p,ids,"join");
  expect(v.events.slice(1,3)).toMatchObject([{beam:"join"},{beam:"join"}]);
  api!.setBeam(p,[ids[1]!],"break");
  expect(v.events[1]).toMatchObject({beam:"break"});
  expect(parseProject(p)).toEqual(p);
  api!.setBeam(p,ids,"auto");
  expect(p).toEqual(before);
  expect(()=>api!.setBeam(p,[ids[0]!],"join")).toThrow();
});
