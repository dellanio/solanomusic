import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import type { Project } from "../../core/archive";
import { instrumentFor } from "../music";
import "./part-order.css";

type Props={p:Project; id:string; onMove:(delta:number)=>void; onSelect:(partId:string)=>void};

export function PartOrder({p,id,onMove,onSelect}:Props) {
  const [draft,setDraft]=useState<{base:Project; destination:number}>();
  const dragging=useRef(false);
  const details=useRef<HTMLDetailsElement>(null);
  const handle=useRef<HTMLButtonElement>(null);
  const parts=p.score.parts;
  const index=parts.findIndex(item=>item.id===id);
  const destination=draft?.base===p ? draft.destination : index;
  const changed=destination!==index;
  const labels=parts.map((part,i)=>(i+1)+". "+instrumentFor(p,part.id).name);
  const order=parts.map((_,i)=>i);
  order.splice(destination,0,...order.splice(index,1));

  function stage(next:number) {
    if (!parts[next]) return;
    if (details.current) details.current.open=true;
    setDraft(next===index ? undefined : {base:p,destination:next});
  }
  function reset(focus=true) {
    dragging.current=false;
    setDraft(undefined);
    if (focus) handle.current?.focus();
  }
  function apply() {
    if (!changed) return;
    onMove(destination-index);
    reset();
  }

  return <section className="part-order" aria-label="Posição na grade"
    onKeyDown={e=>{
      if (e.key==="Escape" && (changed || dragging.current)) {
        e.preventDefault();
        e.stopPropagation();
        reset();
      }
    }}>
    <div className="ordered-players">
      <label>Parte ativa
        <select value={id} data-active-part onChange={e=>{
          // A troca recria os campos da parte. Restaurar o seletor antes
          // da próxima seta, sem carregar os dados da parte anterior.
          const picker=e.currentTarget;
          const panel=picker.closest("dialog");
          const next=picker.value;
          flushSync(()=>onSelect(next));
          if (!picker.isConnected && panel?.open && document.activeElement===document.body)
            panel.querySelector<HTMLSelectElement>("select[data-active-part]")?.focus();
        }}>
          {parts.map((part,i)=><option value={part.id} key={part.id}>{labels[i]}</option>)}
        </select>
      </label>
      <button type="button" aria-disabled={!destination} tabIndex={destination?0:-1}
        aria-label="Subir parte" onClick={()=>stage(destination-1)}>
        <ArrowUp size={18}/><span>Subir parte</span>
      </button>
      <button type="button" aria-disabled={destination===parts.length-1} tabIndex={destination===parts.length-1?-1:0}
        aria-label="Descer parte" onClick={()=>stage(destination+1)}>
        <ArrowDown size={18}/><span>Descer parte</span>
      </button>
    </div>
    <details ref={details} onToggle={e=>{if (!e.currentTarget.open) reset(false);}}>
      <summary>Ordenar partes</summary>
      <p className="helper" id="move-instructions">Arraste, toque ou use ↑ e ↓ na alça. Enter aplica e Esc cancela.</p>
      <button type="button" ref={handle} draggable className="outline part-handle" aria-label="Mover parte ativa"
        aria-describedby="move-instructions" onKeyDown={e=>{
          if (e.key==="ArrowUp" || e.key==="ArrowDown") {
            e.preventDefault();
            stage(destination+(e.key==="ArrowDown"?1:-1));
          } else if (e.key==="Enter" && changed) {
            e.preventDefault();
            apply();
          }
        }}
        onClick={()=>details.current?.querySelector<HTMLButtonElement>("[data-part-target][aria-pressed=true]")?.focus()}
        onDragStart={e=>{
          dragging.current=true;
          e.dataTransfer.effectAllowed="move";
          e.dataTransfer.setData("application/x-solano-part","move");
        }}
        onDragEnd={()=>{if (dragging.current) reset(false);}}>
        <GripVertical size={18}/> Mover parte ativa
      </button>
      <div className="part-targets" role="group" aria-label="Posições de destino">
        {parts.map((part,i)=><button key={part.id} type="button" data-part-target={i+1}
          aria-label={"Levar à posição "+(i+1)} aria-pressed={destination===i}
          onClick={()=>stage(i)}
          onDragOver={e=>{
            if (!dragging.current) return;
            e.preventDefault();
            e.dataTransfer.dropEffect="move";
            if (destination!==i) stage(i);
          }}
          onDrop={e=>{
            if (!dragging.current) return;
            e.preventDefault();
            dragging.current=false;
            stage(i);
          }}>{i+1}</button>)}
      </div>
      {changed && <>
        <input type="hidden" name="pendingPartMove" value={destination+1}/>
        <div role="region" aria-label="Prévia da ordem" className="part-order-review" aria-live="polite">
          <strong>Da posição {index+1} para a {destination+1}</strong>
          <ol>{order.map(i=><li key={parts[i]!.id}>{instrumentFor(p,parts[i]!.id).name}</li>)}</ol>
        </div>
        <div className="ensemble-actions">
          <button type="button" className="outline" onClick={()=>reset()}>Cancelar movimento</button>
          <button type="button" className="primary" onClick={apply}>Aplicar ordem</button>
        </div>
      </>}
    </details>
  </section>;
}
