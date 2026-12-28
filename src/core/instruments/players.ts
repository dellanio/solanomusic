import { parseProject, type Project } from "../archive";
import { exercises } from "../exercises";
import type { Part } from "../model";
import { distance, length, segments } from "../selection/interval";
import type { Place } from "../selection/region";
import { compare, subtract, sum, type Fraction } from "../time";
import {
  playerSchema, setPlayerSpans, validatePlayers, type Player, type PlayerSpan,
} from "./player-data";

export type PlayerInput = {player:Player; partId:string; from:Place; to:Place; release?:boolean};
export type PlayerCue = {
  kind:"entry" | "change"; playerId:string; partId:string; measureId:string;
  index:number; at:Fraction; label:string; gap:Fraction|null;
};
export type PlayerPeriod = {
  partId:string; staffIds:string[]; instrumentId:string; version:number; writtenOffset:number;
  from:Place; to:Place;
};
export type PlayerNote = {
  id:string; staffId:string; partId:string; voiceId:string; index:number;
  at:Fraction; duration:Fraction; real:number[]; written:number[];
};
export type PlayerPlan = {
  player:Player; periods:PlayerPeriod[]; notes:PlayerNote[]; cues:PlayerCue[]; warnings:string[];
};
export type PlayerPreview = {project:Project; plan:PlayerPlan};

type Sounding = {partId:string; index:number; until:Fraction; exercise:number};
function silence(part: Part, last: Sounding, index: number, at: Fraction) {
  if (last.index===index) return subtract(at,last.until);
  const spans = [subtract(length(part.measures[last.index]!),last.until)];
  for (let i=last.index+1;i<index;i++) spans.push(length(part.measures[i]!));
  return sum([...spans,at]);
}

/** Roteiro da leitura escrita, sem expandir repetições. A troca ocorre no
 * primeiro ataque de outra parte. Pausas só entram na conta do intervalo. */
export function playerPlans(p: Project): PlayerPlan[] {
  const profiles = new Map(p.instruments.map(item=>[item.id,item]));
  const plans = new Map<string,PlayerPlan>();
  for (const player of p.score.players ?? []) {
    plans.set(player.id,{player:{...player},periods:[],notes:[],cues:[],warnings:[]});
  }
  const blocks:number[] = [];
  for (const {first,end} of exercises(p)) {
    for (let i=first;i<end;i++) blocks.push(first);
  }
  const last = new Map<string,Sounding>();
  const onPart = new Map<string,string>();
  validatePlayers(p.score,({playerId,index,part,staff,voice,note})=>{
    const profile=profiles.get(part.instrumentId)!;
    const plan=plans.get(playerId)!;
    const real=[note.midi,...(note.extra??[])];
    plan.notes.push({
      id:note.id,staffId:staff.id,partId:part.id,voiceId:voice.id,index,at:note.start,duration:note.duration,
      real,written:real.map(midi=>midi+profile.writtenOffset),
    });
    const exercise=blocks[index]!;
    const prev=last.get(playerId);
    // Quando duas pessoas revezam a parte, identifique a volta da primeira
    // mesmo que ela não tenha tocado outro instrumento durante a pausa.
    const entry=!prev || prev.exercise!==exercise || (prev.partId===part.id && onPart.get(part.id)!==playerId);
    onPart.set(part.id,playerId);
    if (entry || prev.partId!==part.id) {
      const gap=entry ? null : silence(part,prev,index,note.start);
      const label=plan.player.name+" · "+(entry ? "" : "trocar para ")+profile.name;
      plan.cues.push({kind:entry ? "entry" : "change", playerId,partId:part.id,
        measureId:part.measures[index]!.id,index,at:note.start,label,gap});
      if (gap && !gap[0]) plan.warnings.push("Compasso "+(index+1)+" · troca sem pausa para "+profile.name+".");
    }
    // O ataque mais recente em uma das mãos pode acabar antes da outra.
    const until=sum([note.start,note.duration]);
    if (!prev || prev.index!==index || compare(prev.until,until)<0)
      last.set(playerId,{partId:part.id,index,until,exercise});
  });
  for (const part of p.score.parts) {
    const profile=profiles.get(part.instrumentId)!;
    for (const [index,bar] of part.measures.entries()) {
      for (const {playerId,from,to} of bar.players ?? []) {
        const periods=plans.get(playerId)!.periods;
        const prev=periods.at(-1);
        const adjacent=prev?.partId===part.id && (
          (prev.to.index===index && !compare(prev.to.at,from)) ||
          (prev.to.index+1===index && blocks[index]!==index && !from[0] &&
            !compare(prev.to.at,length(part.measures[index-1]!))));
        if (adjacent) prev.to={index,at:to};
        else periods.push({
          partId:part.id,staffIds:[part.id,...(part.staves??[]).map(s=>s.id)],instrumentId:profile.id,
          version:profile.version??1,writtenOffset:profile.writtenOffset,from:{index,at:from},to:{index,at:to},
        });
      }
    }
  }
  return [...plans.values()];
}

export function playerPlan(p: Project, playerId: string): PlayerPlan {
  const plan=playerPlans(p).find(item=>item.player.id===playerId);
  if (!plan) throw new Error("Escolha um músico desta obra.");
  return plan;
}

export function playerCues(p: Project, partId: string): PlayerCue[] {
  if (!p.score.players?.length) return [];
  return playerPlans(p).flatMap(plan=>plan.cues.filter(cue=>cue.partId===partId))
    .sort((a,b)=>a.index-b.index || compare(a.at,b.at));
}

/** Substitui somente a interseção com o músico selecionado. Um músico
 * diferente precisa ser liberado antes de receber outro vínculo. */
export function previewPlayer(p: Project, input: PlayerInput): PlayerPreview {
  validatePlayers(p.score);
  const player=playerSchema.parse(input.player);
  const copy=structuredClone(p);
  const part=copy.score.parts.find(item=>item.id===input.partId);
  if (!part) throw new Error("Escolha uma parte da obra. As pautas auxiliares seguem a parte principal.");
  const registered=copy.score.players ??= [];
  const known=registered.find(person=>person.id===player.id);
  if (!known && input.release) throw new Error("Escolha um músico já registrado para liberar o intervalo.");
  if (known && known.name!==player.name) throw new Error("A identificação escolhida não corresponde ao músico.");
  if (!known) {
    if (registered.length>=256) throw new Error("A obra aceita até 256 músicos.");
    if (registered.some(person=>person.name.toLocaleLowerCase("pt-BR")===player.name.toLocaleLowerCase("pt-BR")))
      throw new Error("Esta identificação já existe. Escolha o músico na lista.");
    registered.push(player);
  }
  let touched=false;
  const duration=distance(part,input.from,input.to);
  for (const {index,start,end} of segments(part,input.from,duration)) {
    const bar=part.measures[index]!;
    const next:PlayerSpan[]=[];
    for (const span of bar.players ?? []) {
      if (compare(span.to,start)<=0 || compare(span.from,end)>=0) {
        next.push(span);
        continue;
      }
      if (span.playerId!==player.id) {
        if (!input.release) throw new Error("Há vínculo com outro músico no compasso "+(index+1)+". Libere esse trecho antes.");
        next.push(span);
        continue;
      }
      touched=true;
      if (compare(span.from,start)<0) next.push({...span,to:start});
      if (compare(span.to,end)>0) next.push({...span,from:end});
    }
    if (!input.release) next.push({playerId:player.id,from:start,to:end});
    setPlayerSpans(bar,next);
  }
  if (input.release && !touched) throw new Error("O músico não tem vínculo com a parte nesse intervalo.");
  copy.score.revision++;
  const project=parseProject(copy);
  return {project,plan:playerPlan(project,player.id)};
}
