import { useState } from "react";
import type { Project } from "../../core/archive";
import { staffs, type MusicEvent } from "../../core/model";
import { locate } from "../music";
import type { Position } from "../edit";

export function pulseAt(p:Project, index:number) {
  let bpm=p.layouts.bpm??96, from=-1;
  const lines=staffs(p.score);
  const groups=lines.find(line=>line.measures[index]!.groups)?.measures[index]?.groups;
  for (let i=index;i>=0;i--) {
    const tempo=lines.find(line=>line.measures[i]?.bpm!==undefined)?.measures[i]?.bpm;
    if (tempo!==undefined) { bpm=tempo;from=i;break; }
  }
  return { bpm, from, groups };
}

export function Pulse({p,index,event,current}:{
  p:Project;index:number;event:MusicEvent;current:ReturnType<typeof pulseAt>;
}) {
  const [scope,setScope]=useState(current.from===index?"local":current.from<0?"base":"keep");
  const [bpm,setBpm]=useState(String(current.bpm));
  const meter=p.score.parts[0]!.measures[index]!.meter;
  return <>
    <label>Aplicar andamento
      <select name="scope" value={scope} onChange={ev=>{
        const value=ev.target.value;
        setScope(value);
        setBpm(String(value==="base"?p.layouts.bpm??96:current.bpm));
      }}>
        <option value="base">Andamento inicial</option>
        <option value="local">A partir do compasso {index+1}</option>
        {current.from>=0 && current.from!==index && <option value="keep">Manter o andamento anterior</option>}
        {current.from===index && <option value="remove">Remover mudança deste compasso</option>}
      </select>
    </label>
    {(scope==="base" || scope==="local") && <label>Batidas por minuto
      <input autoFocus name="value" required type="number" min={20} max={320}
        value={bpm} onChange={e=>setBpm(e.target.value)} aria-describedby="pulse-note"/>
    </label>}
    <p id="pulse-note">A semínima é a unidade de tempo. Cada mudança vale até a próxima indicação.</p>
    <label>Grupos de pulsação · {meter.join("/")}
      <input name="groups" type="text" maxLength={191} aria-describedby="pulse-help"
        placeholder={meter[0]===7?"2+2+3":meter[0]===6?"3+3":"Automático"} defaultValue={current.groups?.join("+")??""}/>
    </label>
    <p id="pulse-help">No compasso {index+1}, some {meter[0]} usando +. Deixe em branco para restaurar o padrão da fórmula.</p>
    {event.kind==="note" && <>
      <label>Duração tocada da nota (%)
        <input name="gate" type="number" min={1} max={100} step={1} placeholder="Automática" defaultValue={event.gate??""}
          aria-describedby="gate-tip"/>
      </label>
      <p id="gate-tip">A figura escrita continua igual. Deixe em branco para respeitar a articulação. Em notas ligadas, edite o primeiro ataque.</p>
    </>}
  </>;
}

export function applyPulse(p:Project,pos:Position,index:number,data:FormData) {
  const { m, e }=locate(p,pos.voiceId,pos.start);
  const raw=String(data.get("groups")??"").trim();
  const groups=raw?raw.split("+").map(part=>{
    if(!/^[1-9]\d?$/.test(part.trim()) || Number(part)>64) throw new Error("Separe grupos de 1 a 64 com o sinal +.");
    return Number(part);
  }):undefined;
  if(groups && (groups.length>64 || groups.reduce((total,n)=>total+n,0)!==m.meter[0]))
    throw new Error("Os grupos de pulsação devem somar "+m.meter[0]+".");
  const bpm=Number(data.get("value")),scope=data.get("scope");
  if ((scope==="base" || scope==="local") && (!Number.isInteger(bpm) || bpm<20 || bpm>320))
    throw new Error("Use um andamento entre 20 e 320.");
  if(scope==="base") p.layouts.bpm=bpm;
  for (const line of staffs(p.score)) {
    const bar=line.measures[index]!;
    if(scope==="local") bar.bpm=bpm;
    if(scope==="remove") delete bar.bpm;
    if(groups) bar.groups=[...groups];
    else delete bar.groups;
  }
  if (e.kind==="note" && data.has("gate")) {
    const gate=String(data.get("gate")??"");
    if(gate==="") delete e.gate;
    else if (/^(?:[1-9]\d?|100)$/.test(gate)) e.gate=Number(gate);
    else throw new Error("Use de 1% a 100% para a duração tocada.");
  }
}
