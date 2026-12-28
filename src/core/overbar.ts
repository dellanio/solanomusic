import { checkPositions } from "./indications";
import { parseProject, type Project } from "./archive";
import { partFor, staffs, type Measure, type MusicEvent, type Voice } from "./model";
import { chordTabs } from "./instruments/tab";
import { invalidTies } from "./ties";
import { compare, fraction, subtract, sum, type Fraction } from "./time";

const zero:Fraction=[0,1];
const full=(m:Measure)=>m.pickup??fraction(...m.meter);
const end=(e:MusicEvent)=>sum([e.start,e.duration]);
const id=()=>crypto.randomUUID();
const gap=(start:Fraction,duration:Fraction,hidden=false):MusicEvent=>({ id:id(),kind:"rest",start,duration,hidden });
type Fragment={index:number;start:Fraction;duration:Fraction};
type Conflict={index:number;id:string};
export type SpanPreview={
  readonly source:Project;
  readonly revision:number;
  readonly voiceId:string;
  readonly ordinal:number;
  readonly staffId:string;
  readonly resize:boolean;
  readonly at:Fraction;
  readonly duration:Fraction;
  readonly fragments:Fragment[];
  readonly conflicts:Conflict[];
  readonly extraBars:number;
};

function anchor(p:Project,voiceId:string){
  for(const staff of staffs(p.score))for(const [index,m] of staff.measures.entries()){
    const ordinal=m.voices.findIndex(v=>v.id===voiceId);
    if(ordinal>=0)return {staff,index,ordinal};
  }
  throw new Error("A voz escolhida não está na partitura.");
}

function intersects(e:MusicEvent,start:Fraction,stop:Fraction){
  return compare(end(e),start)>0 && compare(e.start,stop)<0;
}

/** Nunca encurta um ataque preexistente para abrir espaço. A confirmação
 * autoriza somente substituir as notas inteiras enumeradas na prévia. */
export function previewSpan(p:Project,voiceId:string,at:Fraction,len:Fraction,resize=false):SpanPreview {
  const {staff,index:first,ordinal}=anchor(p,voiceId);
  const original=staff.measures[first]!;
  const duration=fraction(...len);
  if(compare(at,full(original))>=0 || !duration[0])
    throw new Error("Escolha um tempo e uma duração dentro da obra.");
  const fragments:Fragment[]=[], conflicts:Conflict[]=[];
  const last=staff.measures.at(-1)!;
  const top=p.score.parts[0]!.measures;
  let remaining=duration,start=fraction(...at),index=first;
  while(remaining[0]) {
    if(index>=4096 || fragments.length>=256)throw new Error("Divida a duração em um trecho menor.");
    if(index>first && top[index] && p.layouts.breaks.includes(top[index]!.id))
      throw new Error("A duração alcança outro exercício. Insira um compasso antes da quebra.");
    const bar=staff.measures[index];
    const available=subtract(bar?full(bar):fraction(...last.meter),start);
    const part=compare(remaining,available)>0?available:remaining;
    const stop=sum([start,part]);
    const voice=bar?.voices[ordinal];
    for (const item of voice?.events??[]) {
      if(!intersects(item,start,stop))continue;
      const initial=index===first && compare(item.start,at)===0;
      if(item.tuplet)throw new Error("O trecho contém uma quiáltera. Selecione outro intervalo ou remova o grupo primeiro.");
      if(item.marks?.some(mark=>mark==="tie" || mark==="slur"))
        throw new Error("A nota contém uma ligadura. Revise a ligação antes de substituir.");
      if(item.kind==="note") {
        if(initial && resize)continue;
        if(compare(item.start,start)<0 || compare(end(item),stop)>0)
          throw new Error("A seleção parcial iria cortar uma nota. Amplie a duração ou escolha outra voz.");
        conflicts.push({index,id:item.id});
      } else if (!initial && compare(item.start,start)>=0 && (item.text || item.marks?.length))
        throw new Error("O trecho contém uma pausa com anotações. Mova as indicações antes de escrever.");
    }
    fragments.push({index,start,duration:part});
    remaining=subtract(remaining,part);
    if(remaining[0] && (bar?.bar==="repeatEnd" || bar?.bar==="repeatBoth"))
      throw new Error("O prolongamento ultrapassa um ritornelo. Confira a ordem antes de ligar.");
    index++;
    start=zero;
  }
  return {source:p,revision:p.score.revision,voiceId,ordinal,staffId:staff.id,
    resize,at,duration,fragments,conflicts,extraBars:Math.max(0,index-staff.measures.length)};
}

function extend(p:Project,n:number) {
  if(!n)return;
  for (const s of staffs(p.score)) {
    const prev=s.measures.at(-1)!;
    for (let j=0;j<n;j++){
      const bar:Measure={id:id(),meter:prev.meter,voices:prev.voices.map(()=>({
        id:id(),events:[gap(zero,fraction(...prev.meter))],
      }))};
      if(prev.groups)bar.groups=[...prev.groups];
      s.measures.push(bar);
    }
    if(prev.bar==="end"){
      delete prev.bar;
      s.measures.at(-1)!.bar="end";
    }
  }
}

function replace(voice:Voice,event:MusicEvent) {
  const stop=end(event),kept:MusicEvent[]=[];
  for(const old of voice.events){
    const until=end(old);
    if(!intersects(old,event.start,stop)) {kept.push(old);continue;}
    if(compare(old.start,event.start)<0)
      kept.push({...old,duration:subtract(event.start,old.start)});
    if(compare(until,stop)>0)
      kept.push(gap(stop,subtract(until,stop),old.kind==="rest" && old.hidden));
  }
  kept.push(event);
  voice.events=kept.sort((a,b)=>compare(a.start,b.start));
}

/** A revisão é confirmada inteira. Até o último teste a origem continua intacta. */
export function writeSpan(p:Project,preview:SpanPreview,midi:number|null,replaceNotes=false) {
  if(preview.source!==p || preview.revision!==p.score.revision)
    throw new Error("A revisão mudou. Refaça a prévia.");
  const plan=previewSpan(p,preview.voiceId,preview.at,preview.duration,preview.resize);
  if(plan.conflicts.length && !replaceNotes)throw new Error("Confirme a substituição das notas indicadas.");
  if(midi!==null && (!Number.isInteger(midi)||midi<0||midi>127))throw new Error("Altura MIDI inválida.");
  const project=structuredClone(p);
  const {staff,index,ordinal}=anchor(project,plan.voiceId);
  const first=staff.measures[index]!.voices[ordinal]!.events.find(e=>compare(e.start,plan.at)===0);
  const previous=staff.measures.flatMap(m=>m.voices[ordinal]?.events??[]);
  const at=previous.findIndex(e=>intersects(e,plan.at,sum([plan.at,plan.fragments[0]!.duration])) &&
    staff.measures[index]!.voices[ordinal]!.events.includes(e));
  if(at>0 && previous[at-1]?.marks?.some(m=>m==="tie" || m==="slur"))
    throw new Error("A seleção recebe uma ligadura. Revise-a antes de substituir.");
  const profile=project.instruments.find(i=>i.id===partFor(project.score,staff.id).instrumentId)!;
  const oldIssues=new Set(invalidTies(previous));
  extend(project,plan.extraBars);
  const ids:string[]=[];
  for(const [i,part] of plan.fragments.entries()){
    const bar=staff.measures[part.index]!;
    while(!bar.voices[ordinal])bar.voices.push({id:id(),events:[gap(zero,full(bar))]});
    const v=bar.voices[ordinal]!;
    const retain=plan.resize && first && first.kind===(midi===null?"rest":"note");
    let item:MusicEvent=midi===null
      ?gap(part.start,part.duration)
      :{kind:"note",midi,id:id(),start:part.start,duration:part.duration};
    if(retain && first){
      item={...first,start:part.start,duration:part.duration};
      if(i!==0){
        item.id=id();
        delete item.marks;
        delete item.text;
        if(item.kind==="note"){
          delete item.grace;delete item.gate;delete item.lyrics;delete item.lyric;
          delete item.chord;delete item.diagram;delete item.chordAnalysis;delete item.chordReview;
        }
      }
    } else if(i===0 && first?.kind==="rest"){
      if(first.marks)item.marks=[...first.marks];
      if(first.text!==undefined)item.text=first.text;
    }
    if(item.kind==="note"){
      if(i<plan.fragments.length-1)item.marks=[...(item.marks??[]),"tie"];
      if(profile.strings && !item.tab) {
        const [base,...extra]=chordTabs(profile,item,true);
        if(base)item.tab=base;
        if(extra.length)item.extraTabs=extra;
      }
    }
    replace(v,item);
    ids.push(item.id);
  }
  if(invalidTies(staff.measures.flatMap(m=>m.voices[ordinal]?.events??[])).some(key=>!oldIssues.has(key)))
    throw new Error("A escrita deixaria uma ponta de ligadura sem destino.");
  project.score.revision++;
  project.layouts=checkPositions(project.score,project.layouts,true);
  return {project:parseProject(project),ids};
}
