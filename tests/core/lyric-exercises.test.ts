import { expect,test } from "vitest";
import { createScore,writeAt } from "../../src/web/music";
import { addLyrics,previewLyrics } from "../../src/core/lyrics";
import { applyLyrics } from "../../src/web/lyrics/LyricFields";
import type { Score } from "../../src/core/model";

function example() {
  const p=createScore("Duas leituras",["flute","voice"],4);
  const [first,second]=p.score.parts;
  p.layouts.breaks.push(first!.measures[2]!.id);
  const voices=second!.measures.map(m=>m.voices[1]!);
  second!.measures[0]!.startNumber=19;
  second!.measures[1]!.startNumber=33;
  second!.measures[2]!.startNumber=1;
  const ids=voices.map(v=>writeAt(v,[0,1],[1,4],64));
  Object.assign(voices[1]!.events[0]!,{lyrics:["Sol"]});
  Object.assign(voices[2]!.events[0]!,{lyrics:["Ray"]});
  for(const v of voices.slice(2)) v.lyricLanguages=["en"];
  return {p,voices,ids,breaks:p.layouts.breaks};
}
const plan=previewLyrics as (s:Score,v:string,e:string,n:number,t:string,b:string[])=>ReturnType<typeof previewLyrics>;
const edit=addLyrics as (s:Score,v:string,e:string,n:number,t:string,lang:string,b:string[])=>Score;

test("SM-18 · cada exercício tem seus próprios ataques, idioma e numeração impressa em qualquer pauta",()=>{
  const {p,voices,ids,breaks}=example();
  const original=structuredClone(p.score);
  const read=plan(p.score,voices[0]!.id,ids[0]!,1,"Lá _ fim",breaks);
  expect(read.available).toBe(2);
  expect(read.anchors.map(a=>a.measure)).toEqual([19,33]);
  expect(read.anchors[1]!.extendsEvent).toBe(ids[0]);
  expect(read.overflow).toEqual(["fim"]);
  expect(()=>edit(p.score,voices[0]!.id,ids[0]!,1,"Lá _ fim","pt-BR",breaks)).toThrow(/excedentes/);
  const score=edit(p.score,voices[0]!.id,ids[0]!,1,"Lá _","pt-BR",breaks);
  expect(score.parts[1]!.measures.slice(2)).toEqual(original.parts[1]!.measures.slice(2));
  expect(score.parts[1]!.measures[1]!.voices[1]!.lyricLanguages).toEqual(["pt-BR"]);
  expect(score.parts[1]!.measures[0]!.voices[0]).toEqual(original.parts[1]!.measures[0]!.voices[0]);
  expect(p.score).toEqual(original);
});

test("SM-18 · o melisma não busca uma sílaba na atividade anterior",()=>{
  const {p,voices,ids,breaks}=example();
  expect(()=>plan(p.score,voices[2]!.id,ids[2]!,1,"_ fim",breaks)).toThrow(/anterior/);
  expect(plan(p.score,voices[2]!.id,ids[2]!,1,"Lá _",breaks).anchors[1]!.extendsEvent).toBe(ids[2]);
});

test("SM-18 · uma sobra na segunda estrofe impede inclusive a aplicação da primeira",()=>{
  const {p,voices,ids,breaks}=example();
  const original=structuredClone(p.score);
  const data=new FormData();
  data.set("verse","1");data.set("value","Sim");data.set("verseValue-2","Sol lá mi");
  const write=applyLyrics as (s:Score,v:string,e:string,fields:FormData,b:string[])=>Score;
  expect(()=>write(p.score,voices[0]!.id,ids[0]!,data,breaks)).toThrow(/Estrofe 2.*excedentes/);
  expect(p.score).toEqual(original);
});
