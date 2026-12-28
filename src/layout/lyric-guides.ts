import type { LyricGuide, Project } from "../core/archive";
import { staffs,partFor } from "../core/model";
import { verseText } from "../core/lyrics";
import type { Fraction } from "../core/time";

export const guideKey=(g:LyricGuide)=>JSON.stringify([g.staffId,g.voice,g.verse]);

/** Uma linha de apoio é lida da própria voz. O arquivo não recebe outra letra nem outro evento. */
export function guideChoices(p:Project,partId:string,selected:LyricGuide[]=[]) {
  const choices=new Map<string,{item:LyricGuide; label:string}>();
  for(const line of staffs(p.score)) {
    const owner=partFor(p.score,line.id);
    if(owner.id===partId) continue;
    const name=p.instruments.find(i=>i.id===owner.instrumentId)!.name;
    const index=p.score.parts.indexOf(owner)+1;
    const hand=owner.staves?.length?" · pauta "+(1+[owner,...owner.staves].findIndex(s=>s.id===line.id)):"";
    function add(item:LyricGuide) {
      const label=index+". "+name+hand+" · voz "+item.voice+" · estrofe "+item.verse;
      choices.set(guideKey(item),{item,label});
    }
    for(const old of selected) if(old.staffId===line.id) add(old);
    for(const m of line.measures) for(const [i,v] of m.voices.entries()) for(const e of v.events) {
      if(e.kind!=="note") continue;
      for(let verse=1;verse<=(e.lyrics?.length??(e.lyric?1:0));verse++) {
        if(verseText(e,verse)) add({staffId:line.id,voice:i+1,verse});
      }
    }
  }
  return [...choices.values()];
}

export type GuideWord={
  eventId:string; start:Fraction; value:string; lane:number; tag:string; source:string; verse:number;
};

export function guideWords(p:Project,choices?:LyricGuide[]) {
  const bars=new Map<number,GuideWord[]>();
  if(!choices?.length) return bars;
  const all=staffs(p.score);
  for(const [lane,item] of choices.entries()) {
    const staff=all.find(line=>line.id===item.staffId)!;
    const part=partFor(p.score,item.staffId);
    const profile=p.instruments.find(i=>i.id===part.instrumentId)!;
    const source=profile.name+" · voz "+item.voice+" · estrofe "+item.verse;
    const tag=(profile.abbr??profile.name.slice(0,5))+" "+item.voice+"."+item.verse;
    for(const [i,m] of staff.measures.entries()) {
      const v=m.voices[item.voice-1];
      if(!v) continue;
      for(const e of v.events) {
        const value=verseText(e,item.verse);
        if(!value) continue;
        const list=bars.get(i)??[];
        list.push({eventId:e.id,start:e.start,value,lane,tag,source,verse:item.verse});
        bars.set(i,list);
      }
    }
  }
  return bars;
}

export type Extension={id:string; verse:number; to:number};

/** Indexe pelo compasso da sílaba, antes de decidir a distribuição visual.
 * Um "_" na mesma linha será unido no desenho normal. Se houver uma quebra
 * entre os dois ataques, o primeiro traço precisa chegar à margem direita. */
export function lyricExtensions(p:Project) {
  const cuts=new Set(p.layouts.breaks);
  const index=new Map<number,Extension[]>();
  for(const line of staffs(p.score)) {
    const previous=new Map<number,{id:string; bar:number}>();
    for(const [bar,m] of line.measures.entries()) {
      if(cuts.has(p.score.parts[0]!.measures[bar]!.id)) previous.clear();
      for(const [position,voice] of m.voices.entries()) for(const e of voice.events) {
        if(e.kind!=="note") continue;
        const verses=e.lyrics?.length?e.lyrics:e.lyric?[e.lyric]:undefined;
        if(!verses) continue;
        for(const [i,text] of verses.entries()) {
          if(!text) continue;
          const lineId=position*16+i;
          const from=previous.get(lineId);
          if(text==="_" && from && from.bar<bar) {
            const list=index.get(from.bar)??[];
            list.push({id:from.id,verse:i+1,to:bar});
            index.set(from.bar,list);
          }
          previous.set(lineId,{id:e.id,bar});
        }
      }
    }
  }
  return index;
}
