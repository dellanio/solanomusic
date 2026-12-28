import { ListMusic, MousePointer2, PenLine, ScanLine } from "lucide-react";
import type { Input } from "../edit";
import "./entry.css";

export type EntryMode="select"|"write"|"range";
const figures:Record<number,string>={
  1:"Semibreve",2:"Mínima",4:"Semínima",8:"Colcheia",16:"Semicolcheia",
  32:"Fusa",64:"Semifusa",128:"Quartifusa",
};

export function EntryTools({mode,input,started,size,setMode,onRead}:{
  mode:EntryMode;input:Input;started:boolean;size:number;setMode:(mode:EntryMode)=>void;onRead:()=>void;
}) {
  const label=mode==="range"?(started?"Escolha o fim":"Escolha o início"):
    mode==="select"?(size===1?"1 item":size+" itens"):
    (input.rest?"Pausa · ":"")+(figures[input.unit]??"1/"+input.unit)+".".repeat(input.dots);
  return <div className="entry-tools" role="group" aria-label="Modo de edição">
    <div>
      <button type="button" aria-label="Selecionar" aria-pressed={mode==="select"}
        title="Selecionar · Esc" aria-keyshortcuts="Escape" onClick={()=>setMode("select")}>
        <MousePointer2 size={16}/>Selecionar</button>
      <button type="button" aria-label="Escrever" aria-pressed={mode==="write"}
        title="Escrever · N" onClick={()=>setMode("write")}>
        <PenLine size={16}/>Escrever</button>
      <button type="button" aria-label="Selecionar trecho" aria-pressed={mode==="range"}
        title="Toque no início e no fim do trecho" onClick={()=>setMode(mode==="range"?"select":"range")}>
        <ScanLine size={17}/>Trecho</button>
    </div>
    <button type="button" aria-label="Eventos e propriedades" className="read-events"
      title="Eventos e propriedades · Enter na seleção" onClick={onRead}>
      <ListMusic size={20}/><span>Eventos</span>
    </button>
    <span role="status">{label}</span>
  </div>;
}
