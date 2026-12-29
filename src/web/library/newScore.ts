import { z } from "zod";
import { parseProject, type Project } from "../../core/archive";
import { instrumentSchema, profile, type Instrument } from "../../core/instruments/profile";
import { identifier } from "../../core/model";
import { quarter, unitFrom } from "../../core/play/tempo";
import { compare, fraction, type Fraction } from "../../core/time";
import { addPart, blank, blankStaff, uid } from "../music";

export const presets = [
  ["duet", "Dueto · flauta e clarinete em Si♭", ["flute","clarinet"]],
  ["ensemble", "Conjunto · seis instrumentos", ["clarinet","alto","flute","piano","voice","kit"]],
  ["choir", "Coro · quatro vozes", ["soprano","contralto","vocal-tenor","vocal-bass"]],
  ["choir-pair", "Coro SATB · duas pautas", ["voice","voice"]],
  ["voice-guitar", "Voz e violão", ["voice","guitar"]],
  ["quartet", "Quarteto de cordas", ["violin","violin","viola","cello"]],
  ["school", "Banda escolar", ["flute","clarinet","alto","trumpet","trombone","tuba","kit"]],
  ["choro", "Choro", ["flute","bandolim","cavaquinho","guitar7","pandeiro"]],
  ["brazil", "Percussão brasileira", ["pandeiro","tamborim","agogo","repinique","surdo"]],
] as const;

export const majors = "Cb Gb Db Ab Eb Bb F C G D A E B F# C#".split(" ");
export const minors = "Abm Ebm Bbm Fm Cm Gm Dm Am Em Bm F#m C#m G#m D#m A#m".split(" ");
const staffSchema = z.object({
  clef:z.enum(["bass","treble","alto","tenor","percussion"]),
  voices:z.array(z.string().trim().min(1).max(64).nullable()).min(1).max(8),
}).strict();
const partSchema = z.object({
  instrument:instrumentSchema, lines:z.array(staffSchema).min(1).max(4),
}).strict();
const formationSchema = z.object({
  id:identifier, name:z.string().trim().min(1).max(60),
  parts:z.array(partSchema).min(1).max(64),
}).strict();
export type Formation = z.infer<typeof formationSchema>;
type Line = z.infer<typeof staffSchema>;
type Player = z.infer<typeof partSchema>;
export type Owner = { id:string; trusted:boolean } | null;
export function modelKey(owner?:Owner) {
  return !owner ? "solano:formacoes:local" : owner.trusted ? "solano:formacoes:conta:"+owner.id : null;
}

export function formationFrom(p: Project, name:string):Formation {
  if (!name.trim() || name.trim().length>60) throw new Error("Dê ao modelo um nome de até 60 caracteres.");
  const parts=p.score.parts.map(part=>{
    const instrument=p.instruments.find(i=>i.id===part.instrumentId)!;
    const lines=[part,...part.staves??[]].map((s,i)=>{
      const bar=s.measures[0]!;
      return {
        clef:bar.clef ?? (i ? "bass" : instrument.clef ?? "treble"),
        voices:bar.voices.map(v=>v.name??null),
      };
    });
    return {instrument,lines};
  });
  return formationSchema.parse({id:uid(),name,parts});
}

export function readModels(key:string | null):Formation[] {
  if (!key) return [];
  const raw=localStorage.getItem(key);
  if (raw===null) return [];
  if (raw.length>1_000_000) throw new Error("O arquivo de modelos excedeu o espaço reservado.");
  const models=z.array(formationSchema).max(32).parse(JSON.parse(raw));
  if (new Set(models.map(model=>model.id)).size!==models.length)
    throw new Error("Há dois modelos com o mesmo identificador.");
  return models;
}

export function saveModels(key:string | null, models: Formation[]) {
  if (!key) throw new Error("Os modelos pessoais exigem um aparelho de confiança.");
  const data=JSON.stringify(models);
  if (models.length>32 || data.length>1_000_000)
    throw new Error("Sem espaço para outro modelo. Remova um dos seus modelos para continuar.");
  localStorage.setItem(key,data);
}

function line(clef:Line["clef"],voices:Line["voices"]=[null,null,null,null]):Line {
  return {clef,voices};
}
function player(instrument:Instrument):Player {
  const lines=[line(instrument.clef??"treble")];
  if (instrument.grand) lines.push(line("bass"));
  return {instrument,lines};
}
export function playersFor(choice:string,models:Formation[]=[]):Player[] {
  if (choice.startsWith("personal:")) {
    const model=models.find(m=>"personal:"+m.id===choice);
    if (!model) throw new Error("Escolha um modelo que ainda esteja neste navegador.");
    return formationSchema.parse(model).parts;
  }
  if (choice==="choir-pair") return [
    {instrument:{...profile("voice"),id:"satb-high",name:"Soprano e contralto",abbr:"S/A"},
      lines:[line("treble",["Soprano","Contralto"])]},
    {instrument:{...profile("voice"),id:"satb-low",name:"Tenor e baixo",abbr:"T/B",clef:"bass"},
      lines:[line("bass",["Tenor","Baixo"])]},
  ];
  const list=presets.find(([key])=>choice===key)?.[2] ?? [choice];
  return list.map(key=>player(profile(key)));
}

function meterValue(input:string):Fraction {
  const match=/^(\d{1,2})\s*\/\s*(\d{1,3})$/.exec(input);
  const n=Number(match?.[1]), d=Number(match?.[2]);
  if (!match || !n || n>64 || d<1 || d>128 || !Number.isInteger(Math.log2(d)))
    throw new Error("Use uma fórmula como 4/4, 6/8 ou 7/8. O denominador deve ser potência de dois até 128.");
  return [n,d];
}

export function createFromPreset(data:FormData,models:Formation[]=[]):Project {
  const field=(name:string,fallback="")=>String(data.get(name)??fallback).trim();
  const players=playersFor(field("instrument","flute"),models);
  const key=field("key","C");
  if (![...majors,...minors].includes(key)) throw new Error("Escolha um tom de concerto.");
  const meter=meterValue(field("meter","4/4"));
  const groups=field("groups") ? field("groups").split("+").map(x=>/^\s*\d{1,2}\s*$/.test(x)?Number(x):NaN) : null;
  if (groups && (groups.some(n=>!(n>0)) || groups.reduce((a,b)=>a+b,0)!==meter[0]))
    throw new Error("Os grupos precisam somar "+meter[0]+".");
  const bpm=Number(field("bpm","96")), unit=unitFrom(field("tempoUnit","1/4"));
  if (!Number.isInteger(bpm) || bpm<20 || bpm>320) throw new Error("Use de 20 a 320 batidas por minuto.");
  const pickup=field("pickup") ? fraction(...meterValue(field("pickup"))) : null;
  if (pickup && compare(pickup,meter)>=0) throw new Error("A anacruse precisa ser menor que o compasso.");
  const sheet=data.has("sheet");
  const bars=Number(field("bars",sheet?"2":"8"));
  if (!Number.isInteger(bars) || bars<1 || bars>128) throw new Error("Escolha de 1 a 128 compassos por trecho.");
  const count=sheet?4:1, span=bars+(pickup?1:0);
  const grid=Array.from({length:span*count},(_,i)=>{
    const bar=blank(meter);
    if (i%span===0) {
      if (key!=="C") bar.key=key;
      if (pickup) bar.pickup=pickup;
    }
    if (groups) bar.groups=groups;
    return bar;
  });
  const title=field("title") || (sheet?"Folha de exercícios":"Sem título");
  const p:Project={score:{id:uid(),title,revision:0,parts:[]},instruments:[],
    layouts:{view:"written",bpm,breaks:[],...(unit===quarter?{}:{tempoUnit:unit})}};
  for (const {instrument,lines} of players) {
    const part=addPart(p,instrument,grid);
    if (lines.length===1) delete part.staves;
    else part.staves=lines.slice(1).map(l=>blankStaff(grid,l.clef));
    for (const [i,staff] of [part,...part.staves??[]].entries()) {
      const setup=lines[i]!;
      for (const [j,m] of staff.measures.entries()) {
        if (j%span===0) m.clef=setup.clef;
        if (setup.voices.length>m.voices.length) {
          const extra=blank(m.meter,setup.voices.length-m.voices.length).voices;
          if (m.pickup) for (const v of extra) v.events[0]!.duration=m.pickup;
          m.voices.push(...extra);
        }
        m.voices=m.voices.slice(0,setup.voices.length);
        setup.voices.forEach((name,v)=>{if(name) m.voices[v]!.name=name;});
      }
    }
  }
  p.layouts.breaks=Array.from({length:count},(_,i)=>p.score.parts[0]!.measures[i*span]!.id);
  if (sheet) p.layouts.blocks=Array.from({length:count},()=>({id:uid(),title:""}));
  return parseProject(p);
}
