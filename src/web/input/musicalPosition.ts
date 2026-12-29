import type { Project } from "../../core/archive";
import type { Instrument } from "../../core/instruments/profile";
import { measureNumber } from "../../core/measures";
import { displayPitch } from "../../core/pitch";
import { fraction, type Fraction } from "../../core/time";
import type { Position } from "../edit";
import { instrumentFor, locate, staffOf } from "../music";

export type Cursor = Pick<Position,"voiceId"|"start">;

// O tempo começa em 1. Só usar vírgula se couber em duas casas sem arredondar.
// Multiplicar antes de dividir em bigint protege numeradores grandes de arquivos.
export function beatLabel(start: Fraction, meter: Fraction) {
  const pulses=BigInt(start[0])*BigInt(meter[1]);
  const divisor=BigInt(start[1]);
  const whole=Number(pulses/divisor)+1;
  const [n,d]=fraction(Number(pulses%divisor),start[1]);
  if (!n) return String(whole);
  if (100%d===0) return (whole+n/d).toLocaleString("pt-BR",{useGrouping:false,maximumFractionDigits:2});
  return whole+" + "+n+"/"+d;
}

export function describePosition(
  {m,v,e}: ReturnType<typeof locate>, instrument: Instrument, number: number, start: Fraction,
) {
  const beat=beatLabel(start,m.meter);
  const voice="Voz "+(m.voices.indexOf(v)+1)+(v.name?" · "+v.name:"");
  const note=e.kind==="rest" ? "Pausa" :
    instrument.percussion ? (instrument.kit?.find(h=>h.id===e.hit)?.name ?? "Golpe") :
    instrument.writtenOffset ? "Altura escrita "+displayPitch(e.midi,instrument,"written")+
      ". Som real "+displayPitch(e.midi,instrument,"concert") : displayPitch(e.midi,instrument,"concert");
  const place="Compasso "+number+", tempo "+beat+", "+voice+".";
  return {number,beat,voice,place,spoken:instrument.name+". "+note+". "+place};
}

export function playbackPosition(p: Project, cursor: Cursor) {
  const line=staffOf(p,cursor.voiceId);
  const point=locate(p,cursor.voiceId,cursor.start);
  const number=measureNumber(line.measures,line.measures.indexOf(point.m));
  return {...describePosition(point,instrumentFor(p,line.id),number,cursor.start),cursor};
}
