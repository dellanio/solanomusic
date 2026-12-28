import { checkPositions } from "../core/indications";
import { parseProject, type Project, type Override } from "../core/archive";
import { staffs, partFor, type Measure, type Part } from "../core/model";
import { transposeChord } from "../core/harmony";
import { printedHands } from "./piano";
import { playersInView } from "../core/instruments/player-data";
import { playerPlans, type PlayerCue } from "../core/instruments/players";
import { compare, fraction } from "../core/time";
import { measureNumber } from "../core/measures";
import { guideWords, lyricExtensions, type GuideWord, type Extension } from "./lyric-guides";
import { containsCue, printSlots, type PrintSlot } from "./rests";
import type { Instrument } from "../core/instruments/profile";

function selected(p: Project, partId?: string): Part {
  const part = partId ? p.score.parts.find(s => s.id === partId) : p.score.parts[0];
  if (!part) throw new Error("Parte indisponível na grade.");
  return part;
}

export function layoutFor(p: Project, partId?: string): Override {
  return p.layouts.overrides?.find(item=>item.partId === partId) ?? {};
}

/** Os compassos da grade são os mesmos objetos na vista individual. */
export function partView(p: Project, partId: string): Project {
  const part = selected(p,partId);
  const layouts = { ...p.layouts, breaks: p.score.parts[0]!.measures.flatMap((m,i) =>
    p.layouts.breaks.includes(m.id) ? [part.measures[i]!.id] : []),
  };
  const score=playersInView({...p.score,parts:[part]});
  if (layouts.overrides) {
    const scoped=layouts.overrides.filter(item=>item.partId===partId).map(item=>{
      // Uma parte extraída não possui as pautas de origem da referência.
      const {lyricGuides,...own}=item;
      return own;
    });
    const positions=layoutFor(p).positions;
    if (positions?.length) scoped.push({positions});
    layouts.overrides=checkPositions(score,{overrides:scoped},true).overrides
      .filter(item=>item.partId || item.positions?.length);
  }
  return {score,instruments:p.instruments.filter(i=>i.id===part.instrumentId),layouts};
}

export function applyOverride(p: Project, partId: string | undefined, change: Omit<Override,"partId"> | null) {
  const overrides = (p.layouts.overrides ?? []).filter(item=>item.partId !== partId);
  if (change) overrides.push({...layoutFor(p,partId),...change,partId});
  const layouts = {...p.layouts, overrides};
  parseProject({...p, layouts});
  if (overrides.length) p.layouts.overrides = overrides;
  else delete p.layouts.overrides;
}

export function keyFor(key: string, offset: number) {
  if (offset % 12 === 0) return key;
  const shifted = transposeChord(key,offset);
  const aliases: Record<string,string> = { "D#":"Eb","G#":"Ab","A#":"Bb","Dbm":"C#m","Gbm":"F#m","Cbm":"Bm" };
  return aliases[shifted] ?? shifted;
}

export type StaffRow = {
  id: string; partId: string; lower: boolean; instrument: Instrument;
  offset: number; measures: Measure[];
};
export type SystemRow = {
  cues?: string[];
  group: number; first: boolean; start: number; measures: Measure[]; staves: StaffRow[];
  slots?:PrintSlot[];
  guides?:GuideWord[][];
  extensions?:Extension[];
};

/** Ler as trocas na grade completa para preservar a origem da indicação na
 * parte isolada. Os rótulos pertencem à revisão em memória, nunca ao arquivo
 * de layout. Reservar espaço apenas para os músicos da vista pedida. */
function cueLabels(p: Project, partId?: string) {
  const byBar = new Map<number,PlayerCue[]>();
  if (!p.score.players?.length) return new Map<number,string[]>();
  for (const {cues} of playerPlans(p)) for (const entry of cues) {
    if (partId && entry.partId!==partId) continue;
    const items=byBar.get(entry.index)??[];
    items.push(entry);
    byBar.set(entry.index,items);
  }
  const voices=new Map(p.score.parts.map(part=>[part.id,part.measures]));
  const labels=new Map<number,string[]>();
  for (const [i,items] of byBar) {
    items.sort((a,b)=>compare(a.at,b.at));
    labels.set(i,items.map(cue=>{
      const bars=voices.get(cue.partId)!;
      const [n,d]=fraction(cue.at[0]*bars[i]!.meter[1],cue.at[1]);
      const beat=1+Math.floor(n/d)+(n%d?" + "+n%d+"/"+d:"");
      return "C. "+measureNumber(bars,i)+" · tempo "+beat+" · "+cue.label;
    }));
  }
  return labels;
}

/** O editor conserva alvos por compasso. A prova pode agrupar as pausas de uma parte. */
export function proofPlan(p:Project,partId?:string) {
  return pagePlan(p,4,partId,false,true);
}

/** A distribuição é calculada uma vez por sistema. Cada pauta mantém sua clave. */
export function pagePlan(p: Project, width: number, partId?: string, narrow = false, printing = false): SystemRow[][] {
  const layout = layoutFor(p,partId);
  const columns = narrow ? Math.min(width,layout.columns ?? width) : layout.columns ?? width;
  if (!Number.isInteger(columns) || columns < 1) throw new Error("Distribuição inválida.");
  const part = selected(p,partId);
  const main = p.score.parts[0]!.measures;
  const ids = new Set(p.layouts.breaks);
  const starts = new Set(layout.systemBreaks ?? []);
  const pages = new Set(layout.pageBreaks ?? []);
  // Os identificadores são de instrumentos da grade, jamais da mão avulsa.
  // A prova segue a ordem vigente e conserva as âncoras e as quebras da grade.
  const study=printing && !partId && layout.studyParts ? new Set(layout.studyParts) : undefined;
  const visibleParts=partId?[part]:study?p.score.parts.filter(line=>study.has(line.id)):p.score.parts;
  const selectedStaves=staffs({...p.score,parts:visibleParts});
  function boundary(index:number) {
    const id=part.measures[index]!.id;
    return ids.has(main[index]!.id) || pages.has(id) || starts.has(id);
  }
  const collapsed=printing && layout.multiRest && (partId!==undefined || p.score.parts.length===1);
  const lyricCues=guideWords(p,layout.lyricGuides);
  const extenders=lyricExtensions(p);
  const places=collapsed ? printSlots(selectedStaves,staffs(p.score),i=>
    boundary(i)||lyricCues.has(i)||lyricCues.has(i-1)) : undefined;
  const lines = selectedStaves.map(staff => {
    const owner = partFor(p.score,staff.id);
    const instrument = p.instruments.find(i => i.id===owner.instrumentId)!;
    const offset = p.layouts.view === "written" ? instrument.writtenOffset : 0;
    let clef: Measure["clef"] = instrument.clef ?? "treble";
    let key = "C";
    const measures = staff.measures.map((m,index) => {
      if (ids.has(main[index]!.id)) {
        clef=staff.id===owner.id ? instrument.clef??"treble" : "bass";
        key="C";
      }
      clef = m.clef ?? clef;
      key = m.key ?? key;
      const written = instrument.percussion ? "C" : keyFor(key,offset);
      return {...m,clef,key:written};
    });
    return {id:staff.id,partId:owner.id,lower:staff.id!==owner.id,instrument,offset,measures};
  });
  const marks=cueLabels(p,partId);
  const result: SystemRow[][] = [[]];
  let group = 0;
  let used = 0;
  const maxHeight = (layout.landscape ? (layout.paper==="Carta" ? 216 : 210) :
    layout.paper==="Carta" ? 279 : 297) - 2*(layout.margin ?? 15) - 32;
  const size=places?.length ?? main.length;
  const barAt=(slot:number)=>places ? places[slot]?.index ?? main.length : slot;
  for (let i=0; i<size; ) {
    const start=barAt(i);
    const first = start===0 || ids.has(main[start]!.id);
    if (first && start>0) group++;
    let next=i+1;
    while (next<size && next-i<columns && !boundary(barAt(next))) next++;
    const end=barAt(next);
    const slots=places?.slice(i,next);
    const all = printedHands(lines.map(line => ({...line,
      measures:slots ? slots.map(s=>line.measures[s.index]!) : line.measures.slice(start,end),
    })));
    const sounding=new Set(layout.hideEmpty ? all.filter(s=>s.measures.some(m=>
      containsCue(m) || m.voices.some(v=>v.events.some(e=>e.kind==="note"))
    )).map(s=>s.partId) : []);
    const visible = layout.hideEmpty ? all.filter(s=>sounding.has(s.partId)) : all;
    const staves = visible.length ? visible : all;
    const extensions:Extension[]=[];
    if(extenders.size) for(let column=start;column<end;column++)
      for(const entry of extenders.get(column)??[]) if(entry.to>=end) extensions.push(entry);
    const guides=lyricCues.size ? (slots?.map(s=>s.index) ?? Array.from({length:end-start},(_,j)=>start+j))
      .map(col=>lyricCues.get(col)??[]) : undefined;
    const extraLanes=guides ? new Set(guides.flat().map(g=>g.lane)).size : 0;
    const cues:string[]=[];
    for(let i=start;i<end;i++) cues.push(...(marks.get(i)??[]));
    const cueHeight = cues.reduce((mm,label)=>mm+5*Math.max(1,Math.ceil(label.length/64)),0);
    const h = cueHeight + staves.reduce((height,s)=>{
      const verses = Math.max(0,...s.measures.flatMap(m=>m.voices.flatMap(v=>v.events.map(e=>e.kind==="note"?e.lyrics?.length??0:0))));
      const diagrams = s.measures.some(m=>m.voices.some(v=>v.events.some(e=>e.kind==="note" && e.diagram)));
      const tab = layout.showTab === false ? 0 : (s.instrument.strings?.length ?? 0)*2.2;
      return height + (layout.staffSize ?? 7)*3.4 + (layout.staffGap ?? 2) + tab + verses*3.5 + (diagrams?16:0);
    },0) + extraLanes*3.5 + (layout.systemGap ?? 4) +
      (first && p.layouts.blocks?.[group]?.title ? 8 : 0);
    let page = result.at(-1)!;
    if (page.length && (pages.has(part.measures[start]!.id) || used+h>maxHeight || page.length === 4)) {
      page = [];
      result.push(page);
      used = 0;
    }
    page.push({first,group,start,measures:part.measures.slice(start,end),staves,...(slots?{slots}:{}),...(cues.length?{cues}:{}),...(extraLanes?{guides:guides!}:{}),
      ...(extensions.length?{extensions}:{})});
    used+=h;
    i=next;
  }
  return result;
}
