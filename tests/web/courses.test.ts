import { expect, test } from "vitest";
import { parseProject, readProject, writeProject, type Project } from "../../src/core/archive";
import { coursePitches } from "../../src/core/instruments/tab";
import { midiBytes } from "../../src/core/play/midi";
import type { Position } from "../../src/web/edit";
import { createScore, instrumentFor, writeAt } from "../../src/web/music";

type API = { updateCourses:(p:Project,pos:Position,id:string,data:FormData)=>void };
const api=import.meta.glob<API>("../../src/web/ensemble/Courses.tsx",{eager:true})["../../src/web/ensemble/Courses.tsx"];
function change() {
  expect(api?.updateCourses).toBeTypeOf("function");
  return api!.updateCourses;
}
function setup(high=false) {
  const p=createScore("Ordens pessoais",["guitar","guitar"],1);
  const part=p.score.parts[0]!;
  const voice=part.measures[0]!.voices[0]!;
  const inst=instrumentFor(p,part.id);
  if (high) {
    inst.strings=[110];
    inst.frets=17;
    inst.absoluteHigh=127;
    inst.high=127;
  }
  writeAt(voice,[0,1],[1,4],high ? 119 : 43);
  const note=voice.events[0]!;
  if (note.kind!=="note") throw new Error("Nota de teste ausente.");
  note.tab=high ? {string:1,fret:9} : {string:6,fret:3};
  const pos={voiceId:voice.id,ids:[note.id],start:note.start};
  const data=new FormData();
  inst.strings!.forEach((n,i)=>{
    data.set("tuning-"+(i+1),String(n));
    data.set("pair-"+(i+1),"single");
  });
  data.set("retune","pitch");
  data.set("capo","0");
  return {p,inst,note,pos,id:part.id,data};
}

test("SM-37 · a ordem em par fica só na parte escolhida, reabre e preserva os bytes MIDI",async()=>{
  const update=change();
  const {p,inst,note,pos,id,data}=setup();
  const original=structuredClone(p);
  const midi=midiBytes(p);
  data.set("pair-1","-12");
  data.set("pair-2","0");
  data.set("pair-6","12");
  update(p,pos,id,data);
  const next=instrumentFor(p,id);
  expect(next.id).not.toBe(inst.id);
  expect(next.pairs).toEqual([-12,0,null,null,null,12]);
  expect(coursePitches(next,note.tab!)).toEqual([43,55]);
  expect(coursePitches(next,{string:2,fret:0})).toEqual([59,59]);
  expect(coursePitches(next,{string:1,fret:0})).toEqual([64,52]);
  expect(p.score.parts[0]!.measures).toEqual(original.score.parts[0]!.measures);
  expect(p.score.parts[1]).toEqual(original.score.parts[1]);
  expect(instrumentFor(p,p.score.parts[1]!.id)).toEqual(original.instruments[0]);
  expect(midiBytes(p)).toEqual(midi);
  expect(await readProject(await writeProject(p))).toEqual({status:"ok",project:p});
});

test("SM-37 · uma segunda corda possível solta mas impossível na casa usada cancela toda a edição",()=>{
  const update=change();
  const {p,pos,id,data}=setup(true);
  const before=structuredClone(p);
  data.set("pair-1","12");
  expect(()=>update(p,pos,id,data)).toThrow(/MIDI|compasso|posição/i);
  expect(p).toEqual(before);
});

test("SM-37 · afinação e remoção do par na mesma confirmação consideram o estado final",()=>{
  const update=change();
  const {p,inst,note,pos,id,data}=setup(true);
  note.midi=115;
  note.tab={string:1,fret:5};
  inst.pairs=[12];
  expect(parseProject(p)).toEqual(p);
  data.set("tuning-1","116");
  data.set("retune","position");
  update(p,pos,id,data);
  const next=instrumentFor(p,id);
  expect(coursePitches(next,{string:1,fret:5})).toEqual([121]);
  expect(p.score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({midi:121,tab:{string:1,fret:5}});
  expect(p.instruments.find(i=>i.id==="guitar")?.pairs).toEqual([12]);
  expect(parseProject(p)).toEqual(p);
});

test("M07 · campos legados preservam a escolha manual e um formulário parcial não apaga as ordens",()=>{
  const update=change();
  const {p,inst,pos,id,data}=setup();
  inst.pairs=[0,0,null,null,null,12];
  const original=structuredClone(p);
  data.delete("pair-1");
  expect(()=>update(p,pos,id,data)).toThrow(/ordem|ordens/i);
  data.set("pair-1","7");
  expect(()=>update(p,pos,id,data)).toThrow(/ordem|ordens/i);
  expect(p).toEqual(original);
  for (let i=1;i<=6;i++) data.delete("pair-"+i);
  data.set("tuning-6","38");
  update(p,pos,id,data);
  expect(instrumentFor(p,id).pairs).toEqual([0,0,null,null,null,12]);
  expect(p.score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({midi:43,tab:{string:6,fret:5}});
});
