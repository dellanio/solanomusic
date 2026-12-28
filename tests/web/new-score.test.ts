import { expect, test } from "vitest";
import { parseProject, readProject, writeProject, type Project } from "../../src/core/archive";
import { staffs } from "../../src/core/model";
import { pagePlan } from "../../src/layout/part";
import { createScore, demo } from "../../src/web/music";

type Model = { id:string; name:string; parts:unknown[] };
type Factory = {
  createFromPreset:(data:FormData, models?:Model[])=>Project;
  formationFrom:(p:Project, name:string)=>Model;
  modelKey:(owner?:{id:string;trusted:boolean}|null)=>string | null;
};
const modules=import.meta.glob<Factory>("../../src/web/library/newScore.ts",{eager:true});
function factory(){
  const api=modules["../../src/web/library/newScore.ts"];
  expect(api, "A criação deve atender à configuração além do instrumento").toBeDefined();
  return api!;
}
function form(data: Record<string,string> = {}) {
  const f=new FormData();
  for (const [key,value] of Object.entries(data)) f.set(key,value);
  return f;
}

test("SM-08 cria oito compassos com uma flauta, sem título obrigatório ou alterações posteriores",()=>{
  const p=factory().createFromPreset(form());
  expect(p.score).toMatchObject({revision:0,title:"Sem título"});
  expect(p.score.parts).toHaveLength(1);
  expect(p.score.parts[0]!.measures).toHaveLength(8);
  expect(p.score.parts[0]!.measures[0]).toMatchObject({meter:[4,4]});
  expect(p.layouts).toMatchObject({view:"written",bpm:96});
  expect(p.instruments[0]?.id).toBe("flute");
});

test("SM-08 cada formação tem pautas reais e vozes identificáveis",()=>{
  const api=factory();
  const counts={duet:2,ensemble:7,piano:2,choir:4,"choir-pair":2,"voice-guitar":2,
    quartet:4,school:7,choro:5,brazil:5};
  for(const [instrument,n] of Object.entries(counts)){
    const p=api.createFromPreset(form({instrument}));
    expect(staffs(p.score),instrument).toHaveLength(n);
    expect(parseProject(p)).toEqual(p);
    expect(staffs(p.score).every(s=>s.measures.length===8)).toBe(true);
    if(instrument==="choir-pair") {
      expect(staffs(p.score).map(s=>s.measures[0]!.voices.map(v=>Reflect.get(v,"name"))))
        .toEqual([["Soprano","Contralto"],["Tenor","Baixo"]]);
      expect(staffs(p.score).map(s=>s.measures[0]!.clef)).toEqual(["treble","bass"]);
    }
    if(instrument==="quartet") {
      expect(p.score.parts.map(s=>s.instrumentId)).toEqual(["violin","violin","viola","cello"]);
      expect(new Set(p.score.parts.map(s=>s.id)).size).toBe(4);
    }
  }
});

test("SM-08 o tom real, pulso e anacruse chegam às duas mãos e ao arquivo",async()=>{
  const p=factory().createFromPreset(form({instrument:"ensemble",title:"  Três grupos  ",key:"Eb",
    meter:"7/8",groups:"2+2+3",bpm:"74",tempoUnit:"3/8",pickup:"1/8",bars:"3"}));
  expect(p.score.title).toBe("Três grupos");
  expect(p.layouts).toMatchObject({bpm:74,tempoUnit:[3,8]});
  for (const line of staffs(p.score)) {
    expect(line.measures).toHaveLength(4);
    expect(line.measures[0]).toMatchObject({pickup:[1,8],meter:[7,8],key:"Eb",groups:[2,2,3]});
    expect(line.measures[0]!.voices.every(v=>v.events[0]!.duration.join("/")==="1/8")).toBe(true);
    expect(line.measures[1]!.voices[0]!.events[0]!.duration).toEqual([7,8]);
    expect(line.measures.at(-1)).not.toHaveProperty("pickup");
  }
  expect(await readProject(await writeProject(p))).toEqual({status:"ok", project:p});
});

test("SM-08 rejeita uma indicação inválida antes de criar ou salvar o projeto",()=>{
  const {createFromPreset}=factory();
  for(const invalid of [{meter:"3/5"},{meter:"0/4"},{bars:"129"},{groups:"2+3"},{bpm:"0"},
    {pickup:"4/4"},{tempoUnit:"0/4"},{key:"Hx"},{instrument:"personal:inexistente"}]) {
    expect(()=>createFromPreset(form(invalid))).toThrow();
  }
});

test("SM-08 o modelo pessoal guarda a formação sem o título, autoria nem as notas",()=>{
  const api=factory();
  const original=demo();
  original.layouts.composer="Pessoa do exercício";
  original.instruments[0]!.name="Meu clarinete";
  const model=api.formationFrom(original,"  Madeiras  ");
  expect(model.name).toBe("Madeiras");
  const json=JSON.stringify(model);
  for (const value of [original.score.id,original.layouts.composer,original.score.title,"events","lyrics","measures"]) {
    expect(json).not.toContain(value);
  }
  const p=api.createFromPreset(form({instrument:"personal:"+model.id,bars:"1"}),[model]);
  expect(p.instruments[0]!.name).toBe("Meu clarinete");
  expect(p.score.parts[0]!.measures[0]!.voices.every(v=>v.events.every(e=>e.kind==="rest"))).toBe(true);
  expect(api.modelKey()).toBe("solano:formacoes:local");
  expect(api.modelKey({id:"local",trusted:true})).toBe("solano:formacoes:conta:local");
  expect(api.modelKey({id:"outra",trusted:false})).toBeNull();
  expect(()=>api.formationFrom(createScore("A","piano")," ")).toThrow();
});

test("SM-20 quatro exercícios independentes de dois compassos começam em uma página A4",()=>{
  const p=factory().createFromPreset(form({sheet:"on"}));
  const bars=p.score.parts[0]!.measures;
  expect(p.layouts.breaks).toEqual([0,2,4,6].map(i=>bars[i]!.id));
  const blocks: {id:string}[] = Reflect.get(p.layouts,"blocks") ?? [];
  expect(blocks).toHaveLength(4);
  expect(new Set(blocks.map(b=>b.id)).size).toBe(4);
  expect(pagePlan(p,4)).toHaveLength(1);
  expect(pagePlan(p,4)[0]!.map(s=>s.group)).toEqual([0,1,2,3]);
});
