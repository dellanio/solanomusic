import { useState } from "react";
import { tupletLengths } from "../../core/groups";

const units = ["Semibreve","Mínima","Semínima","Colcheia","Semicolcheia","Fusa","Semifusa","Quartifusa"];

export function TupletFields({bar,voice}:{bar:number;voice:number}) {
  const [actual,setActual]=useState(3);
  const [normal,setNormal]=useState(2);
  const [unit,setUnit]=useState(8);
  let preview:string;
  try {
    const {span,each}=tupletLengths({actual,normal,unit});
    preview="O grupo ocupa "+span.join("/")+" de semibreve. Cada figura dura "+each.join("/")+".";
  } catch {
    preview="Confira a quantidade de figuras e a duração.";
  }
  return <>
    <p>Compasso {bar} · Voz {voice}. O grupo começa no tempo selecionado.</p>
    <div className="pair">
      <label>Figuras<input type="number" required min={2} max={32} name="actual"
        defaultValue={actual} onChange={e=>setActual(e.target.valueAsNumber)}/></label>
      <label>No tempo de<input type="number" required min={1} max={32} name="normal"
        defaultValue={normal} onChange={e=>setNormal(e.target.valueAsNumber)}/></label>
    </div>
    <label>Unidade<select name="unit" defaultValue={unit} onChange={e=>setUnit(Number(e.target.value))}>
      {units.map((name,i)=><option key={name} value={2**i}>{name} · 1/{2**i}</option>)}
    </select></label>
    <p role="status">{preview}</p>
    <p>A primeira nota é mantida. Preencha as outras posições pelas pausas.</p>
  </>;
}
