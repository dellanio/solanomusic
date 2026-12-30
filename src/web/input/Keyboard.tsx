import { useEffect, useRef, useState } from "react";
import { Cable, CircleStop } from "lucide-react";
import { connectMidi } from "./midi";
import { displayPitch } from "../../core/pitch";
import type { Input } from "../edit";

type Props = { input:Input; onMessage:(value:Uint8Array)=>void; position:string };

export function Keyboard({input,onMessage,position}: Props) {
  const [octave,setOctave] = useState(4);
  const [status,setStatus] = useState("");
  const [waiting,setWaiting] = useState(false);
  const callback = useRef(onMessage);
  const close = useRef<(()=>void)|null>(null);
  const active = useRef(false);
  useEffect(()=>{callback.current = onMessage;});
  useEffect(()=>{
    active.current=true;
    return ()=>{ active.current=false; close.current?.(); close.current=null; };
  },[]);
  async function toggle() {
    if (close.current) {
      close.current(); close.current=null;
      setStatus("Entrada MIDI desconectada.");
      return;
    }
    setWaiting(true);
    try {
      const stop = await connectMidi(
        navigator.requestMIDIAccess?.bind(navigator),
        msg => { if (active.current) callback.current(msg); },
        count => {
          if (!active.current) return;
          setStatus(count === 0
            ? "Nenhuma entrada MIDI conectada. Aguardando um aparelho. O teclado virtual continua disponível."
            : count === 1
              ? "Entrada MIDI conectada. A janela aberta recebe as notas."
              : count + " entradas MIDI conectadas. A janela aberta recebe as notas.");
        },
      );
      if (!active.current) { stop(); return; }
      close.current = stop;
    } catch (err) {
      if (active.current) setStatus(err instanceof Error ? err.message : "Use o teclado virtual ou digite as notas.");
    } finally { if (active.current) setWaiting(false); }
  }
  return <>
    <div className="row-controls" style={{flexWrap:"wrap",gap:10}}>
      <strong>Teclado virtual</strong>
      <button type="button" className="outline" disabled={waiting} onClick={()=>void toggle()}>
        {close.current ? <CircleStop size={17}/> : <Cable size={17}/>}
        {waiting ? "Conectando…" : close.current ? "Desconectar MIDI" : "Conectar MIDI"}
      </button>
    </div>
    {status && <p role="status">{status}</p>}
    <p>Som real · {input.unit===0.5?"Breve (2/1)":"1/"+input.unit}{input.dots>0?" com "+input.dots+" ponto(s)":""}. Cada tecla insere uma nota e avança o cursor.</p>
    <div className="row-controls">
      <button type="button" className="outline" disabled={octave<=-1} onClick={()=>setOctave(o=>o-1)}>− Oitava</button>
      <strong aria-live="polite"><span className="sr-only">Oitava </span>{octave}</strong>
      <button type="button" className="outline" disabled={octave>=9} onClick={()=>setOctave(o=>o+1)}>+ Oitava</button>
    </div>
    <div className="piano-keys" role="group" aria-label="Notas em som real"
      style={{
        marginInline:"clamp(-12px, calc(50% - 156px), 0px)",
        gridTemplateColumns:octave === 9 ? "repeat(5,minmax(0,1fr))" : undefined,
      }}>
      {Array.from({length:octave === 9 ? 8 : 12},(_,i)=>{
        const midi=(octave+1)*12+i;
        const name=displayPitch(midi,{writtenOffset:0},"concert");
        const spoken=name.replace(/-?\d+$/," $&");
        const dark = [1,3,6,8,10].includes(i);
        const col = [1,1,2,2,3,4,4,5,5,6,6,7][i]!;
        return <button type="button" key={i} aria-label={spoken} title={spoken}
          className={dark?"acc-key":""}
          style={dark ? {
            // A tecla preta ocupa o alvo inteiro. As bordas transparentes
            // separam as superfícies sem reduzir a área útil de toque.
            gridColumn:col, width:"100%", marginLeft:"50%", height:"47%",
            borderInline:"clamp(5px, 1vw, 8px) solid transparent", backgroundClip:"padding-box",
          } : {gridColumn:col, zIndex:0}}
          onClick={()=>onMessage(Uint8Array.of(144,midi,96))}>{dark?"":name.replace(/-?\d+$/,"")}</button>;
      })}
    </div>
    <output aria-live="polite">{position}</output>
    <p>Feche para voltar à pauta. O teclado do computador continua disponível no editor.</p>
  </>;
}
