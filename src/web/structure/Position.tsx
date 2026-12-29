import { useState } from "react";
import type { Measure } from "../../core/model";
import { fraction, compare, type Fraction } from "../../core/time";
import { lengthOf } from "../music";
import { measureNumber } from "../../core/measures";

type Props={bars:Measure[];index:number;voice:number;at:Fraction;instrument:string};

export function PositionFields({bars,index,voice,at,instrument}:Props) {
  const [number,setNumber]=useState(index+1);
  const bar=bars[number-1];
  const places=bar?Math.ceil(lengthOf(bar)[0]*bar.meter[1]/lengthOf(bar)[1]):1;
  const beats=bar && number===index+1?fraction(at[0]*bar.meter[1],at[1]):[0,1] as const;
  return <>
    <p>{instrument}{bar?" · "+bar.meter.join("/")+" · número impresso "+measureNumber(bars,number-1):""}</p>
    <div className="pair">
      <label>Compasso<input type="number" min={1} max={bars.length} name="measure" required
        defaultValue={index+1} onChange={event=>setNumber(Number(event.target.value))}/></label>
      <label>Tempo<input type="number" min={1} max={places} name="beat" required key={number}
        defaultValue={1+Math.floor(beats[0]/beats[1])}/></label>
    </div>
    <label>Fração adicional de tempo
      <input name="fraction" key={"extra"+number} autoComplete="off" placeholder="0" maxLength={11}
        defaultValue={beats[0]%beats[1]?(beats[0]%beats[1])+"/"+beats[1]:""}/>
    </label>
    <p>Para a metade do tempo, use 1/2. Deixe o campo vazio para o início.</p>
    <label>Voz<select name="voice" defaultValue={voice+1}>
      {Array.from({length:8},(_,i)=><option value={i+1} key={i}>Voz {i+1}{!bar?.voices[i]?" · criar":""}</option>)}
    </select></label>
  </>;
}

export function readPosition(bars:Measure[],data:FormData){
  const index=Number(data.get("measure"))-1;
  const voice=Number(data.get("voice"))-1;
  const beat=Number(data.get("beat"))-1;
  const extra=String(data.get("fraction")??"").trim();
  const bar=bars[index];
  if(!bar || !Number.isInteger(voice) || voice<0 || voice>7 || !Number.isInteger(beat) || beat<0)
    throw new Error("Confira o compasso, o tempo e a voz.");
  let n=0,d=1;
  if(extra && extra!=="0"){
    const match=/^(\d{1,5})\s*\/\s*([1-9]\d{0,4})$/.exec(extra);
    if(!match || Number(match[1])>=Number(match[2]))
      throw new Error("Informe uma fração de tempo menor que 1. Por exemplo, 1/2.");
    n=Number(match[1]);d=Number(match[2]);
  }
  const start=fraction(beat*d+n,d*bar.meter[1]);
  if(compare(start,lengthOf(bar))>=0)throw new Error("Esse tempo fica fora do compasso escolhido.");
  return {index,voice,start};
}
