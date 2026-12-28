import { useState } from "react";
import type { Project } from "../../core/archive";
import { expandRoute, type Mix } from "../playback";
import { instrumentFor } from "../music";
import { soundFallback } from "../../core/instruments/profile";

export type Rehearsal = {
  mix:Mix;
  light:boolean;
  linear:boolean;
  speed:number;
};
export const defaultRehearsal:Rehearsal={mix:{},light:false,linear:false,speed:100};

export function previewTone(midi:number) {
  const ctx=new AudioContext();
  const source=ctx.createOscillator();
  const amp=ctx.createGain();
  const now=ctx.currentTime;
  source.frequency.value=440*2**((midi-69)/12);
  amp.gain.setValueAtTime(0,now);
  amp.gain.linearRampToValueAtTime(0.12,now+0.012);
  amp.gain.exponentialRampToValueAtTime(0.001,now+0.35);
  source.connect(amp); amp.connect(ctx.destination);
  source.onended=()=>void ctx.close();
  source.start(now);
  source.stop(now+0.36);
}

export function readRehearsal(p:Project,data:FormData):Rehearsal {
  const mix:Mix = Object.create(null);
  p.score.parts.forEach((part,i)=>{
    const id = String(data.get("sound-"+i)??"");
    mix[part.id]={
      solo:data.has("solo-"+i),mute:data.has("mute-"+i),
      volume:Number(data.get("level-"+i))/100,pan:Number(data.get("pan-"+i))/100,
      ...(id ? {instrument:id} : {}),
    };
  });
  return {mix, light:data.has("light"),linear:data.has("linear"),speed:Number(data.get("speed"))};
}

export function Mixer({p,volume,settings}:{p:Project;volume:number;settings:Rehearsal}) {
  const [reset,setReset]=useState(false);
  const [master,setMaster]=useState(Math.round(volume*100));
  let route:string;
  try { route=expandRoute(p.score).map(i=>i+1).join(" → "); }
  catch (err) { route=err instanceof Error ? err.message : "Confira as repetições."; }
  return <>
    <label>Volume geral · {master}%
      <input type="range" name="value" min="0" max="100" value={master} onChange={e=>setMaster(+e.target.value)}/>
    </label>
    <div className="ensemble-actions">
      <label className="flag"><input type="checkbox" name="light" defaultChecked={settings.light}/>Modo leve</label>
      <label className="flag"><input type="checkbox" name="linear" defaultChecked={settings.linear}/>Tocar sem saltos</label>
    </div>
    <details><summary>Ordem de execução e velocidade</summary>
      <p className="route">{route}</p>
      <label>Velocidade de estudo (%)<input type="number" min={25} max={200} step={5} name="speed" defaultValue={settings.speed}/></label>
    </details>
    <p className="helper">O ensaio usa síntese aproximada. O MP3 inclui o conjunto completo, salvo se você escolher a mistura atual.</p>
    {p.score.parts.map((part,i)=>{
      const inst=instrumentFor(p,part.id);
      const mix=Object.hasOwn(settings.mix,part.id)?settings.mix[part.id]:undefined;
      return <fieldset className="channel" key={part.id}>
        <legend>{i+1}. {inst.name}</legend>
        <span className="helper">{soundFallback(inst)}</span>
        <div className="ensemble-actions">
          <label key={"s"+reset} className="flag"><input type="checkbox" aria-label={"Solo "+(i+1)} name={"solo-"+i} defaultChecked={!reset && !!mix?.solo}/>Solo</label>
          <label key={"m"+reset} className="flag"><input type="checkbox" aria-label={"Silenciar "+(i+1)} name={"mute-"+i} defaultChecked={!reset && !!mix?.mute}/>Silenciar</label>
          <button type="button" className="outline" onClick={()=>previewTone(inst.kit?.[0]?.midi??60)}>Testar</button>
        </div>
        <div className="form-grid">
          <label>Volume<input name={"level-"+i} type="range" min={0} max={100} defaultValue={(mix?.volume??1)*100}/></label>
          <label>Panorama<input name={"pan-"+i} type="range" min={-100} max={100} defaultValue={(mix?.pan??0)*100}/></label>
        </div>
        <label>Timbre de ensaio
          <select name={"sound-"+i} defaultValue={mix?.instrument??""}>
            <option value="">Do instrumento</option>
            {p.instruments.filter(item=>item.sound!=="none").map(item=><option key={item.id} value={item.id}>{item.name} · síntese</option>)}
          </select>
        </label>
      </fieldset>;
    })}
    <button type="button" className="outline" onClick={e=>{
      e.currentTarget.form?.querySelectorAll<HTMLInputElement>('[name^="solo-"], [name^="mute-"]').forEach(input=>{input.checked=false;});
      setReset(true);
    }}>Limpar solos e silêncios</button>
  </>;
}
