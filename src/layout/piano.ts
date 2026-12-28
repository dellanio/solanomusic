import type { Measure, MusicEvent, Voice } from "../core/model";
import type { StaffRow } from "./part";

/** Pausas internas do desenho conservam o instante da próxima figura.
 * Não são eventos novos do arquivo e nunca recebem alvos para o ponteiro. */
function spacer(e:MusicEvent) {
  return {
    kind:"rest" as const, id:e.id, start:e.start, duration:e.duration,
    hidden:true, layoutSpacer:true,
    ...(e.tuplet?{tuplet:e.tuplet}:{}),
    ...(e.ratio?{ratio:e.ratio}:{}),
  };
}
export function isSpacer(event:MusicEvent) {
  return event.kind==="rest" && "layoutSpacer" in event;
}
function moved(e:MusicEvent) {
  return e.kind==="note" && e.crossStaff===true;
}
function project(m:Measure, other:Measure):Measure {
  const incoming:Voice[]=[];
  for(const voice of other.voices) if(voice.events.some(moved)) {
    incoming.push({
      ...voice,
      events:voice.events.map(e=>moved(e)?e:spacer(e)),
    });
  }
  if (!incoming.length && !m.voices.some(v=>v.events.some(moved))) return m;
  const home=m.voices.map(v=>v.events.some(moved)
    ? {...v,events:v.events.map(e=>moved(e)?spacer(e):e)} : v);
  return {...m,voices:[...home,...incoming]};
}

/** A posição, o identificador, o som e a duração continuam na voz de origem.
 * As duas cópias de desenho são compostas a partir do mesmo par imutável. */
export function printedHands(lines:StaffRow[]):StaffRow[] {
  if(!lines.some(s=>s.lower)) return lines;
  return lines.map(line=>{
    const hands=lines.filter(s=>s.partId===line.partId);
    if(hands.length!==2) return line;
    const other=hands.find(s=>s.id!==line.id)!;
    return {...line,measures:line.measures.map((bar,i)=>project(bar,other.measures[i]!))};
  });
}
