import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Project } from "../../core/archive";
import { analyzeChord } from "../../core/harmony";
import { measureNumber } from "../../core/measures";
import { partFor, staffs, type MusicEvent, type Staff } from "../../core/model";
import { displayPitch } from "../../core/pitch";
import { compare } from "../../core/time";
import { byId } from "../catalog";
import { duration, type Position } from "../edit";
import { instrumentFor, locate, staffOf } from "../music";
import { beatLabel, type Cursor } from "./musicalPosition";
import "./inspector.css";

type Spot = { line: Staff; index: number; voice: number; event: number };
type Edit = "chord" | "lyric" | "text" | "pitch";

function here(p: Project, pos: Cursor): Spot {
  const line = staffOf(p,pos.voiceId);
  const {m,v,e} = locate(p,pos.voiceId,pos.start);
  return {line,index:line.measures.indexOf(m),voice:m.voices.indexOf(v),event:v.events.indexOf(e)};
}

function neighbor(spot: Spot, step: 1 | -1): Spot | undefined {
  const {line,index,voice,event} = spot;
  if (line.measures[index]!.voices[voice]!.events[event+step]) return {...spot,event:event+step};
  for (let i=index+step; line.measures[i]; i+=step) {
    const v = line.measures[i]!.voices[voice];
    if (v) return {line,index:i,voice,event:step===1?0:v.events.length-1};
  }
}

function figure(e: MusicEvent): string {
  const value=e.duration.join("/");
  if (e.ratio) return byId.get("duration-"+e.ratio.unit)?.label+" · "+e.ratio.actual+" em "+e.ratio.normal+" ("+value+")";
  for (const unit of [0.5,1,2,4,8,16,32,64,128]) {
    for (let dots=0; dots<=3; dots++) {
      if (compare(duration({unit,dots,rest:false}),e.duration)===0)
        return byId.get("duration-"+unit)!.label+[""," com ponto"," com dois pontos"," com três pontos"][dots]+" ("+value+")";
    }
  }
  return value+" de semibreve";
}

function staffLabel(p: Project,line: Staff) {
  const part = partFor(p.score,line.id);
  const name=instrumentFor(p,line.id).name;
  if (!part.staves?.length) return name;
  const n=part.staves.findIndex(s=>s.id===line.id);
  return name+(n===-1?" · mão direita":n===0?" · mão esquerda":" · pauta "+(n+2));
}

function details(p: Project, line: Staff, e: MusicEvent) {
  const profile = instrumentFor(p,line.id);
  const rows: [string,string][] = [];
  if(e.kind==="rest") rows.push(["Pausa",e.hidden?"Oculta":"Visível"]);
  else {
    const pitches=[e.midi,...(e.extra??[])];
    const sound=pitches.map(n=>displayPitch(n,profile,"concert")).join(", ");
    const written=pitches.map(n=>displayPitch(n,profile,"written")).join(", ");
    if(profile.percussion) rows.push(["Golpe",profile.kit?.find(h=>h.id===e.hit)?.name??"MIDI "+e.midi]);
    else {
      rows.push(["Escrita",written]);
      rows.push(["Som real",sound]);
    }
    if(e.accidental) rows.push(["Acidente",byId.get("accidental-"+e.accidental)?.label??e.accidental]);
    if(e.crossStaff) rows.push(["Exibição","Na outra pauta do piano"]);
    if(e.grace?.length) rows.push(["Ornamento",e.grace.map(n=>displayPitch(n,profile,"written")).join(", ")]);
    if(e.tab) rows.push(["Tablatura",[e.tab,...(e.extraTabs??[])].map(t=>t?
      "Corda "+t.string+", casa "+t.fret:"Posição a conferir").join(" · ")]);
    if(e.chord) {
      const {text,review}=analyzeChord(e.chord,profile.writtenOffset);
      rows.push(["Cifra",text+(review?" · conferir grafia":text!==e.chord?" · som real "+e.chord:"")]);
    }
    (e.lyrics??[e.lyric]).forEach((s,i)=>{if(s) rows.push(["Estrofe "+(i+1),s]);});
  }
  rows.push(["Duração",figure(e)]);
  if(e.marks?.length) rows.push(["Sinais",e.marks.map(mark=>byId.get(mark)?.label??mark).join(" · ")]);
  if(e.text)rows.push(["Texto",e.text]);
  return rows;
}

/** Só altera a posição do editor quando o músico confirma para onde ir. */
export function EventInspector({p,pos,paused,go}:{
  paused: {cursor:Cursor; spoken:string; editing:string} | undefined;
  p: Project; pos:Position; go:(dest:Position,edit?:Edit)=>void;
}) {
  const [spot,setSpot]=useState(()=>here(p,paused?.cursor??pos));
  const {line,index,voice,event}=spot;
  const bar=line.measures[index]!;
  const v=bar.voices[voice]!;
  const e=v.events[event]!;
  const beat=beatLabel(e.start,bar.meter);
  const inside=pos.voiceId===v.id && compare(e.start,pos.start)!==0 && locate(p,pos.voiceId,pos.start).e.id===e.id;
  const atPause=paused?.cursor.voiceId===v.id && compare(paused.cursor.start,e.start)===0;
  const before=neighbor(spot,-1),after=neighbor(spot,1);
  const lines=staffs(p.score);
  const target={voiceId:v.id,start:e.start,ids:[e.id]};
  const number=measureNumber(line.measures,index);

  function navigate(line:Staff,index:number,ordinal:number) {
    const m=line.measures[index];
    if(!m)return;
    const voice=m.voices[ordinal]?ordinal:0;
    const events=m.voices[voice]!.events;
    const at=events.findIndex(x=>compare(x.start,e.start)>0);
    setSpot({line,index,voice,event:at<0?events.length-1:Math.max(0,at-1)});
  }
  return <div className="event-reader">
    <div className="reader-filters">
      <label>Pauta para leitura
        <select aria-label="Pauta para leitura" value={line.id} onChange={a=>navigate(lines.find(s=>s.id===a.target.value)!,index,voice)}>
          {lines.map((s,i)=><option key={s.id} value={s.id}>{i+1}. {staffLabel(p,s)}</option>)}
        </select>
      </label>
      <label>Voz
        <select aria-label="Voz" value={voice} onChange={a=>navigate(line,index,Number(a.target.value))}>
          {bar.voices.map((v,i)=><option key={v.id} value={i}>{i+1}{v.name?" · "+v.name:""}</option>)}
        </select>
      </label>
    </div>
    <section aria-label="Evento em foco" aria-live="polite" aria-atomic="true">
      <h3>{staffLabel(p,line)}</h3>
      <p>Compasso {number}{number!==index+1?" (posição "+(index+1)+")":""} · Tempo {beat} · Voz {voice+1}{v.name?" · "+v.name:""}</p>
      {paused ? <>
        <p>Reprodução pausada.{atPause?"":" "+paused.spoken}</p>
        <p>Edição mantida. {paused.editing}</p>
      </> : inside && <p>Cursor de edição no tempo {beatLabel(pos.start,bar.meter)}. O evento começa no tempo {beat}.</p>}
      <dl>{details(p,line,e).map(([term,value])=>
        <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}</dl>
    </section>
    <div className="reader-edit">
      {!instrumentFor(p,line.id).percussion && <button type="button" onClick={()=>go(target,"pitch")}>
        {e.kind==="note" ? "Editar altura" : "Inserir nota"}
      </button>}
      {e.kind==="note" && <>
        <button type="button" onClick={()=>go(target,"lyric")}>Editar letra</button>
        <button type="button" onClick={()=>go(target,"chord")}>Cifra</button>
      </>}
      <button type="button" onClick={()=>go(target,"text")}>Texto</button>
    </div>
    <div className="reader-nav">
      {/* Ao chegar ao extremo, desabilitar sem expulsar o foco do botão. */}
      <button type="button" className="outline" aria-label="Evento anterior" aria-disabled={!before} tabIndex={before?0:-1}
        onClick={()=>before&&setSpot(before)}><ChevronLeft size={18}/>Anterior</button>
      <button type="button" className="outline" aria-label="Próximo evento" aria-disabled={!after} tabIndex={after?0:-1}
        onClick={()=>after&&setSpot(after)}>Próximo<ChevronRight size={18}/></button>
      <button type="button" className="primary" onClick={()=>go(target)}>Ir para este evento</button>
    </div>
  </div>;
}
