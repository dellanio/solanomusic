import type { SpanPreview } from "../../core/overbar";
import { useState } from "react";
import type { Fraction } from "../../core/time";

export type SpanChoice={
  plan:SpanPreview;
  midi:number|null;
  fromMidi:boolean;
};
const show=(value:Fraction)=>value[0]+"/"+value[1];

export function SpanFields({proposal,cancel,confirm}:{
  proposal:SpanChoice;
  cancel:()=>void;
  confirm:(replace:boolean)=>void;
}){
  const [replace,setReplace]=useState(false);
  const {plan,midi}=proposal;
  const conflict=plan.conflicts.length;
  const divided=plan.fragments.length>1;
  return <>
    <p>Voz {plan.ordinal+1} · {show(plan.duration)} de semibreve.
      {divided && (midi===null?" A pausa ocupa mais de um compasso.":" As figuras ligadas terão um único ataque.")}</p>
    <ol className="span-rows">
      {plan.fragments.map(f=><li key={f.index}>
        <strong>Compasso {f.index+1}</strong>
        <span>{show(f.duration)}{midi===null?" de pausa":""}</span>
      </li>)}
    </ol>
    {plan.extraBars>0 && <p>Ao final da grade serão acrescentados {plan.extraBars} compassos em todas as pautas.</p>}
    {conflict>0 && <label className="flag">
      <input type="checkbox" checked={replace} onChange={event=>setReplace(event.target.checked)}/>
      Confirmo a substituição de {conflict} {conflict===1?"nota":"notas"} e dos sinais associados nos compassos {[...new Set(plan.conflicts.map(c=>c.index+1))].join(", ")}.
    </label>}
    <div className="modal-actions">
      <button type="button" onClick={cancel}>Cancelar</button>
      <button type="button" className="primary" disabled={!!conflict&&!replace} onClick={()=>confirm(replace)}>
        {conflict?"Substituir notas":"Aplicar divisão"}
      </button>
    </div>
  </>;
}
