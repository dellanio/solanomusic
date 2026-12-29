import { expect, test } from "vitest";
import { parseProject, readProject, writeProject, type Project } from "../../../src/core/archive";
import { type Instrument, type KitHit, catalog, profile } from "../../../src/core/instruments/profile";
import { hitById, hitByInput, previewHit, resolveHit, setHit } from "../../../src/core/instruments/kit";
import { type Measure } from "../../../src/core/model";
import { defaults } from "../../../src/web/edit";
import { stepInput } from "../../../src/web/input/midi";
import { createScore, writeAt } from "../../../src/web/music";

type Edit = { action: "edit" | "add"; hit: KitHit } | { action: "remove"; id: string };
type API = {
  previewKit: (p:Project,partId:string,edit:Edit) => {
    profile:Instrument; linked:number; requiresConfirmation:boolean;
  };
  saveKit: (p:Project,partId:string,edit:Edit,confirmed?:boolean) => Instrument;
};
const api=import.meta.glob<API>("../../../src/core/instruments/percussion.ts",{eager:true})["../../../src/core/instruments/percussion.ts"];
function actions() {
  expect(api?.previewKit).toBeTypeOf("function");
  expect(api?.saveKit).toBeTypeOf("function");
  return api!;
}

function strike(bar:Measure,inst:Instrument,id:string) {
  const hit=hitById(inst,id);
  const voice=bar.voices[(hit.voice ?? 1)-1]!;
  writeAt(voice,[0,1],[1,1],hit.midi);
  const e=voice.events[0]!;
  if (e.kind!=="note") throw new Error("A preparação do golpe falhou.");
  setHit(inst,e,id);
  return e;
}
const revised = {
  id:"open", name:"Chimbal de ensaio", input:59, midi:54, line:5,
  head:"SQ", voice:3, stem:"down",
} satisfies KitHit;

test("M09 · ensaia todas as técnicas do catálogo sem gravar nem duplicar a chave",()=>{
  const {previewKit}=actions();
  const played:number[]=[];
  const expected:number[]=[];
  for (const inst of catalog.filter(item=>item.kit)) {
    const p=createScore("Técnicas",inst.id,1);
    const part=p.score.parts[0]!;
    const initial=structuredClone(p);
    for (const original of inst.kit!) {
      const draft={...original,name:"Prévia de "+original.name};
      const preview=previewKit(p,part.id,{action:"edit",hit:draft});
      expect(preview.linked).toBe(0);
      expect(preview.requiresConfirmation).toBe(false);
      expect(resolveHit(preview.profile,draft.line,draft.head).name).toBe(draft.name);
      previewHit(preview.profile,draft.id,midi=>played.push(midi));
      expected.push(original.midi);
    }
    expect(p).toEqual(initial);
  }
  expect(played).toHaveLength(58);
  expect(played).toEqual(expected);
});

test("SM-38 · personaliza só a parte escolhida, mantém a âncora e usa a nova voz nas próximas entradas MIDI",async()=>{
  const {previewKit,saveKit}=actions();
  const p=createScore("Duas baterias",["kit","kit"],2);
  const part=p.score.parts[0]!;
  for (const line of p.score.parts) {
    const note=strike(line.measures[0]!,p.instruments[0]!,"open");
    note.text="Fim do compasso";
  }
  const before=structuredClone(p);
  const change={action:"edit",hit:revised} as const;
  const result=previewKit(p,part.id,change);
  expect(result).toMatchObject({linked:1,requiresConfirmation:true});
  expect(hitByInput(result.profile,59)).toEqual(revised);
  expect(()=>saveKit(p,part.id,change)).toThrow(/confirm/i);
  expect(p).toEqual(before);
  const saved=saveKit(p,part.id,change,true);
  expect(saved.id).not.toBe("kit");
  expect(part.instrumentId).toBe(saved.id);
  expect(p.score.parts[1]).toEqual(before.score.parts[1]);
  expect(p.instruments.find(i=>i.id==="kit")).toEqual(profile("kit"));
  expect(saved).toMatchObject({low:36,absoluteLow:36,high:54,absoluteHigh:54});
  expect(resolveHit(saved,5,"X").midi).toBe(42);
  expect(resolveHit(saved,5,"SQ").midi).toBe(54);
  expect(()=>hitByInput(saved,46)).toThrow();
  const original=before.score.parts[0]!.measures[0]!.voices[0]!.events[0]!;
  expect(part.measures[0]!.voices[0]!.events[0]).toEqual({...original,midi:54,head:"SQ"});
  const bar=part.measures[1]!;
  const pos=stepInput(p,{voiceId:bar.voices[0]!.id,start:[0,1],ids:[]},[0x99,59,99],defaults);
  expect(pos?.voiceId).toBe(bar.voices[2]!.id);
  expect(bar.voices[2]!.events[0]).toMatchObject({midi:54,head:"SQ",stem:"down",hit:"open"});
  expect(bar.voices[0]!.events[0]!.kind).toBe("rest");
  expect(await readProject(await writeProject(p))).toEqual({status:"ok",project:p});
});

test("SM-38 · cria uma legenda de linha única e conserva os silêncios ao preparar a voz pedida",()=>{
  const {saveKit}=actions();
  const p=createScore("Uma linha","kit",2);
  const part=p.score.parts[0]!;
  for (const bar of part.measures) bar.voices=bar.voices.slice(0,1);
  p.instruments=[{id:"kit",name:"Peça da turma",percussion:true,clef:"percussion",writtenOffset:0,lines:1}];
  const a={...revised,id:"aberto",line:1,head:"CX" as const,input:0,midi:46,voice:4};
  const b={...a,id:"fechado",name:"Tocar fechado",head:"X" as const,input:2,midi:42};
  saveKit(p,part.id,{action:"add",hit:a});
  const two=saveKit(p,part.id,{action:"add",hit:b});
  expect(p.instruments).toHaveLength(1);
  expect(two).toMatchObject({lines:1,kit:[a,b],low:42,high:46});
  expect(hitByInput(two,0)).toEqual(a);
  for (const bar of part.measures) {
    expect(bar.voices).toHaveLength(4);
    expect(bar.voices.every(v=>v.events.every(e=>e.kind==="rest"))).toBe(true);
  }
  expect(saveKit(p,part.id,{action:"remove",id:b.id}).kit).toEqual([a]);
  expect(()=>saveKit(p,part.id,{action:"remove",id:a.id})).toThrow(/últim|uma técnica/i);
  expect(parseProject(p)).toEqual(p);
});

test("SM-38 · impede editar o perfil errado, retirar uma técnica usada ou sobrepor entradas, linhas e cabeças",()=>{
  const {previewKit,saveKit}=actions();
  const p=createScore("Conflitos",["kit","timpani"],1);
  const part=p.score.parts[0]!;
  const inst=p.instruments[0]!;
  strike(part.measures[0]!,inst,"open");
  const before=structuredClone(p);
  const edit=(hit:KitHit):Edit=>({action:"edit",hit});
  expect(()=>previewKit(p,p.score.parts[1]!.id,edit(revised))).toThrow(/percussão|altura definida/i);
  expect(()=>saveKit(p,part.id,{action:"remove",id:"open"},true)).toThrow(/usad|vinculad/i);
  expect(()=>saveKit(p,part.id,{action:"add",hit:revised})).toThrow(/identificador|existe/i);
  expect(()=>saveKit(p,part.id,edit({...revised,input:42}),true)).toThrow(/entrada/i);
  expect(()=>saveKit(p,part.id,edit({...revised,head:"X"}),true)).toThrow(/cabeça/i);
  expect(()=>saveKit(p,part.id,edit({...revised,midi:42}),true)).toThrow(/som|saída/i);
  for (const fields of [{name:" "},{midi:128},{input:-1},{voice:9},{line:6}]) {
    expect(()=>saveKit(p,part.id,edit({...revised,...fields}),true)).toThrow();
  }
  expect(p).toEqual(before);
});

test("SM-38 · impede romper uma ligadura com outra técnica que compartilha a mesma chave de som",()=>{
  const {saveKit}=actions();
  const p=createScore("Sustentação","kit",2);
  const instrument=p.instruments[0]!;
  const part=p.score.parts[0]!;
  instrument.kit!.push({...revised,id:"outra",line:4,input:58,midi:46,voice:1});
  const first=strike(part.measures[0]!,instrument,"open");
  first.marks=["tie"];
  strike(part.measures[1]!,instrument,"outra");
  const before=structuredClone(p);
  expect(()=>saveKit(p,part.id,{action:"edit",hit:revised},true)).toThrow(/ligadura/i);
  expect(p).toEqual(before);
});
