import { useState } from "react";
import type { Project } from "../../core/archive";
import { staffs, type MusicEvent } from "../../core/model";
import { locate } from "../music";
import type { Position } from "../edit";

import { quarter, tempoUnits, unitFrom } from "../../core/play/tempo";
import type { Fraction } from "../../core/time";

export function pulseAt(p: Project, index: number) {
  let bpm = p.layouts.bpm ?? 96;
  let unit: Fraction = p.layouts.tempoUnit ?? quarter;
  let from = -1;
  const lines = staffs(p.score);
  const groups = lines.find(line => line.measures[index]!.groups)?.measures[index]?.groups;
  let target: number | undefined;
  const breaks = new Set(p.layouts.breaks);
  let first = index;
  while (first > 0 && !breaks.has(lines[0]!.measures[first]!.id)) first--;
  for (let i = first; i <= index; i++) {
    const mark = lines.find(line => line.measures[i]?.bpm !== undefined)?.measures[i];
    if (mark?.bpm !== undefined) {
      bpm = mark.bpm;
      unit = mark.tempoUnit ?? quarter;
      from = i;
    }
    target = lines.find(line => line.measures[i]?.tempoTo !== undefined)?.measures[i]?.tempoTo;
    if (target !== undefined) {
      if (i !== index) bpm = target;
      from = i;
    }
  }
  return { bpm, from, groups, unit, target };
}

export function Pulse({p,index,event,current}:{
  p:Project;index:number;event:MusicEvent;current:ReturnType<typeof pulseAt>;
}) {
  const [scope,setScope]=useState(current.from===index?"local":current.from<0?"base":"keep");
  const [bpm,setBpm]=useState(String(current.bpm));
  const [unit, setUnit] = useState<Fraction>(current.unit);
  const [target, setTarget] = useState(String(current.target ?? ""));
  const meter=p.score.parts[0]!.measures[index]!.meter;
  const rate = (value: string) => (Number(value) * 4 * unit[0] / unit[1]).toLocaleString("pt-BR");
  const edit = scope === "base" || scope === "local";
  const valid = (v: string) => Number.isInteger(Number(v)) && +v >= 20 && +v <= 320;
  return <>
    <label>Aplicar andamento
      <select name="scope" value={scope} onChange={ev=>{
        const value=ev.target.value;
        setScope(value);
        setBpm(String(value==="base"?p.layouts.bpm??96:current.bpm));
        setUnit(value === "base" ? p.layouts.tempoUnit ?? quarter : current.unit);
      }}>
        <option value="base">Andamento inicial</option>
        <option value="local">A partir do compasso {index+1}</option>
        {current.from>=0 && current.from!==index && <option value="keep">Manter o andamento anterior</option>}
        {current.from===index && <option value="remove">Remover mudança deste compasso</option>}
      </select>
    </label>
    {edit && <>
      <label>Batidas por minuto
        <input autoFocus name="value" required type="number" min={20} max={320}
          value={bpm} onChange={e=>setBpm(e.target.value)} aria-describedby="pulse-note"/>
      </label>
      <div>
        <label htmlFor="pulse-unit">Unidade de andamento</label>
        <select id="pulse-unit" name="tempoUnit" value={unit.join("/")} onChange={e => setUnit(unitFrom(e.target.value))}>
          {tempoUnits.map(item => <option value={item.value.join("/")} key={item.name}>{item.name}</option>)}
        </select>
      </div>
    </>}
    {scope === "local" && <label>Andamento no fim do compasso
      <input name="tempoTo" type="number" min={20} max={320} step={1} placeholder="Sem variação"
        value={target} onChange={e => setTarget(e.target.value)} aria-describedby="pulse-note" />
    </label>}
    <p id="pulse-note" aria-live="polite">
      {edit && valid(bpm) ? (scope === "local" && valid(target) ?
        rate(bpm) + " → " + rate(target) + " semínimas por minuto. O valor final continua na barra seguinte." :
        rate(bpm) + " semínimas por minuto.") : null}
      {scope === "local" && " Deixe o fim em branco para manter a velocidade."}
      {scope === "base" && " Para acelerar ou desacelerar, escolha um andamento a partir deste compasso."}
      {scope === "remove" && " A coluna volta a seguir o andamento anterior."}
    </p>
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
  const unit = unitFrom(String(data.get("tempoUnit") ?? "1/4"));
  const end = String(data.get("tempoTo") ?? "").trim();
  if (end && (!Number.isInteger(+end) || +end < 20 || +end > 320)) throw new Error("Use um andamento final entre 20 e 320.");
  if (scope === "base") {
    p.layouts.bpm = bpm;
    if (unit === quarter) delete p.layouts.tempoUnit;
    else p.layouts.tempoUnit = unit;
  }
  for (const line of staffs(p.score)) {
    const bar=line.measures[index]!;
    if (scope === "local") {
      bar.bpm = bpm;
      if (unit === quarter) delete bar.tempoUnit;
      else bar.tempoUnit = unit;
      if (end) bar.tempoTo = +end;
      else delete bar.tempoTo;
    }
    if (scope === "remove") {
      delete bar.bpm;
      delete bar.tempoUnit;
      delete bar.tempoTo;
    }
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
