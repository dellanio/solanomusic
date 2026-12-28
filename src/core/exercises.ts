import { checkPositions } from "./indications";
import { parseProject, type ExerciseBlock, type Project } from "./archive";
import { assertPlayerTransfer, playersInView } from "./instruments/player-data";
import { mapStaffs, staffs, type Measure, type Staff } from "./model";
import { quarter } from "./play/tempo";
import { invalidTies } from "./ties";

/** intervalos [first,end) na grade, inclusive no formato antigo sem títulos. */
export function exercises(p:Project) {
  const bars=p.score.parts[0]!.measures;
  const starts=new Set(p.layouts.breaks);
  const firsts=bars.flatMap((m,i)=>!i || starts.has(m.id)?[i]:[]);
  return firsts.map((first,i)=>{
    const block=p.layouts.blocks?.[i] ?? {id:bars[first]!.id,title:""};
    return {block,first,end:firsts[i+1]??bars.length};
  });
}

export function materializeBlocks(p:Project) {
  if (!p.layouts.blocks) p.layouts.blocks=exercises(p).map(item=>item.block);
  return p.layouts.blocks;
}

export function renameExercise(p:Project,index:number,name:string) {
  const title=name.trim();
  const current=materializeBlocks(p)[index];
  if (!current || title.length>80) throw new Error("Escolha um exercício e um título de até 80 caracteres.");
  current.title=title;
}

export function isolateExercise(p:Project,index:number):Project {
  const selection=exercises(p)[index];
  if (!selection) throw new Error("Escolha um exercício da folha.");
  const {first,end,block}=selection;
  const parts=mapStaffs(p.score,s=>s.measures.slice(first,end));
  const score=playersInView({...p.score,parts,title:block.title||p.score.title+" · Exercício "+(index+1)});
  const ids=new Set(staffs(score).flatMap(s=>s.measures.map(m=>m.id)));
  const layouts={...p.layouts,breaks:[parts[0]!.measures[0]!.id],blocks:[block]};
  if (layouts.overrides) layouts.overrides=layouts.overrides.map(o=>({
    ...o,
    ...(o.pageBreaks?{pageBreaks:o.pageBreaks.filter(id=>ids.has(id))}:{}),
    ...(o.systemBreaks?{systemBreaks:o.systemBreaks.filter(id=>ids.has(id))}:{}),
  }));
  return parseProject({score,layouts:checkPositions(score,layouts,true),instruments:p.instruments});
}

export function freshMeasures(measures:Measure[]) {
  const result=structuredClone(measures);
  const tuplets=new Map<string,string>();
  for (const bar of result) {
    bar.id=crypto.randomUUID();
    for (const voice of bar.voices) {
      voice.id=crypto.randomUUID();
      for (const event of voice.events) {
        event.id=crypto.randomUUID();
        if (!event.tuplet) continue;
        if (!tuplets.has(event.tuplet)) tuplets.set(event.tuplet,crypto.randomUUID());
        event.tuplet=tuplets.get(event.tuplet)!;
      }
    }
  }
  return result;
}

function context(source:Project,line:Staff,first:number,last:number,group:number) {
  const original=line.measures.slice(first,last+1);
  const voiceCount=original.reduce((n,m)=>Math.max(n,m.voices.length),0);
  for (let i=0;i<voiceCount;i++) {
    const events=original.flatMap(m=>m.voices[i]?.events??[]);
    if (invalidTies(events).length)
      throw new Error("O fim corta uma ligadura. Inclua a próxima nota na cópia.");
  }
  const bars=freshMeasures(original);
  const start=bars[0]!;
  let rate=source.layouts.bpm??96;
  let unit=source.layouts.tempoUnit??quarter;
  let key="C";
  let clef:Measure["clef"];
  for (let i=group;i<first;i++) {
    const prev=line.measures[i]!;
    key=prev.key??key;
    clef=prev.clef??clef;
    if (prev.bpm!==undefined) {
      rate=prev.bpm;
      unit=prev.tempoUnit??quarter;
    }
    rate=prev.tempoTo??rate;
  }
  if (clef && !start.clef) start.clef=clef;
  if (!start.key) start.key=key;
  if (start.bpm===undefined) {
    start.bpm=rate;
    if (unit[0]!==1 || unit[1]!==4) start.tempoUnit=unit;
  }
  return bars;
}

/** A origem é uma referência de procedência. Nenhum evento volta a ser lido
 * dela depois da cópia. Os limites passados pela interface são inclusivos. */
export function copyExercise(target:Project,source:Project,first:number,last:number,name:string,
  playerMap?:ReadonlyMap<string,string>) {
  const item=exercises(source).find(s=>s.first<=first && s.end>first);
  if (!item || !Number.isInteger(first) || !Number.isInteger(last) || first>last || last>=item.end)
    throw new Error("Escolha compassos de um único exercício.");
  const title=name.trim();
  if (title.length>80) throw new Error("O título do exercício aceita até 80 caracteres.");
  const taken=exercises(target);
  if (taken.length>=128) throw new Error("A folha aceita até 128 exercícios.");
  const parts=target.score.parts;
  if (parts.length!==source.score.parts.length || parts.some((part,i)=>{
    const other=source.score.parts[i]!;
    if ((part.staves?.length??0)!==(other.staves?.length??0)) return true;
    const a=target.instruments.find(x=>x.id===part.instrumentId);
    const b=source.instruments.find(x=>x.id===other.instrumentId);
    return !a || !b || a.id!==b.id || a.writtenOffset!==b.writtenOffset ||
      a.capo!==b.capo || String(a.strings)!==String(b.strings) || JSON.stringify(a.kit)!==JSON.stringify(b.kit);
  })) throw new Error("Use uma obra com os mesmos instrumentos, afinações e pautas, na mesma ordem.");
  const mapping=assertPlayerTransfer(target.score,source.score,first,last,playerMap);
  const sources=staffs(source.score);
  let i=0;
  const next=mapStaffs(target.score,line=>{
    const copied=context(source,sources[i++]!,first,last,item.first);
    for (const bar of copied) for (const span of bar.players ?? []) span.playerId=mapping.get(span.playerId)!;
    return [...line.measures,...copied];
  });
  const id=next[0]!.measures[parts[0]!.measures.length]!.id;
  const block:ExerciseBlock={id:crypto.randomUUID(),title,origin:{
    scoreId:source.score.id,revision:source.score.revision,first:first+1,last:last+1,
  }};
  const candidate=parseProject({...target,score:{...target.score,parts:next},layouts:{
    ...target.layouts,blocks:[...taken.map(b=>b.block),block],
    breaks:[...taken.map(b=>parts[0]!.measures[b.first]!.id),id],
  }});
  target.score=candidate.score;
  target.layouts=candidate.layouts;
}
