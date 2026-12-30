import type { Project } from "../../src/core/archive";
import type { Part } from "../../src/core/model";

type Kind="enc"|"musx";
export type Trial={
  kind:Kind; version:string; control:string; authorized:boolean; reviewed:boolean;
  reference:boolean; equal:boolean; covered:string[];
};

function counts(part:Part) {
  const staves=[part,...part.staves??[]];
  const events=staves.flatMap(s=>s.measures.flatMap(m=>m.voices.flatMap(v=>v.events)));
  return {
    measures:part.measures.length,
    voices:staves.reduce((n,s)=>n+s.measures.reduce((m,b)=>Math.max(m,b.voices.length),0),0),
    notes:events.reduce((n,e)=>n+(e.kind==="note"?1+(e.extra?.length??0):0),0),
    lyrics:events.reduce((n,e)=>n+(e.kind==="note"?(e.lyrics?.length??(e.lyric?1:0)):0),0),
  };
}

function content(value:unknown):string {
  // IDs de edição são próprios de cada importação. Manter a ordem das vozes e dos eventos.
  return JSON.stringify(value,(_,v:unknown)=>{
    if (!v || typeof v!=="object" || Array.isArray(v)) return v;
    return Object.fromEntries(Object.entries(v).filter(([key])=>key!=="id").sort(([a],[b])=>a.localeCompare(b)));
  });
}

/** Comparar apenas os campos que o modelo consegue representar. Nunca emitir o material musical. */
export function compareCopies(before:Project,after:Project) {
  const bars:{part:number;staff:number;measure:number}[]=[];
  const differences:number[]=[];
  const source=before.score.parts.map(counts);
  const copy=after.score.parts.map(counts);
  for (let i=0;i<Math.max(source.length,copy.length);i++) {
    const a=before.score.parts[i], b=after.score.parts[i];
    if (!a || !b) { differences.push(i+1);continue; }
    const ia=before.instruments.find(p=>p.id===a.instrumentId);
    const ib=after.instruments.find(p=>p.id===b.instrumentId);
    if (ia?.writtenOffset!==ib?.writtenOffset || !!ia?.percussion!==!!ib?.percussion ||
        content(ia?.strings)!==content(ib?.strings)) differences.push(i+1);
    const left=[a,...a.staves??[]],right=[b,...b.staves??[]];
    for (let s=0;s<Math.max(left.length,right.length);s++) {
      const m=left[s]?.measures??[], n=right[s]?.measures??[];
      for (let j=0;j<Math.max(m.length,n.length);j++)
        if (content(m[j])!==content(n[j])) bars.push({part:i+1,staff:s+1,measure:j+1});
    }
  }
  return {source,copy,bars,differences,equal:!bars.length&&!differences.length && before.layouts.bpm===after.layouts.bpm};
}

const common=["curta","longa","coro","cifras","repetições","vozes","transposição","percussão"];
export function assessVersion(kind:Kind,version:string,controls:Trial[]) {
  const rows=controls.filter(item=>item.kind===kind&&item.version===version);
  const ids=new Set(rows.filter(r=>r.control.trim()).map(item=>item.control.trim().normalize("NFC")));
  const invalid=rows.filter(item=>!item.authorized||!item.reference||!item.equal||!item.reviewed);
  const tags=new Set(rows.flatMap(item=>item.covered));
  const specific=kind==="enc"?["letra","articulação","quiáltera aninhada"]:["letra","200","201","último"];
  const missing=[...common,...specific].filter(name=>!tags.has(name));
  const known=!!version.trim() && !/^(?:desconhecida|ignorada|incerta|indeterminada)$/i.test(version.trim());
  return {
    version,kind,distinct:ids.size,failures:invalid.length,missing,
    readyForReview:known && ids.size>=20 && ids.size===rows.length && !invalid.length && !missing.length,
    enabled:false,
  };
}
