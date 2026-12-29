import type { Project } from "../../core/archive";
import { staffs } from "../../core/model";
import { compare } from "../../core/time";
import type { Position } from "../edit";
import { locate, staffOf } from "../music";

function point(p:Project,pos:Position) {
  const staff=staffOf(p,pos.voiceId);
  const {m,v,e}=locate(p,pos.voiceId,pos.start);
  return {staff,bar:staff.measures.indexOf(m),voice:m.voices.indexOf(v),start:e.start,id:e.id};
}

// A âncora permanece a mesma ao voltar uma seta. A direção do gesto não
// altera a ordem de cópia e uma cabeça de acorde representa um único evento.
export function selectRange(p:Project,origin:Position,tip:Position):Position {
  const a=point(p,origin), b=point(p,tip);
  const [from,to]=a.bar<b.bar || (a.bar===b.bar && compare(a.start,b.start)<=0)?[a,b]:[b,a];
  const lines=staffs(p.score);
  const x=lines.findIndex(s=>s.id===a.staff.id), y=lines.findIndex(s=>s.id===b.staff.id);
  const ids:string[]=[];
  for (const line of lines.slice(Math.min(x,y),Math.max(x,y)+1)) {
    for (let index=from.bar;index<=to.bar;index++) {
      const voices=line.measures[index]!.voices;
      for (const v of voices.slice(Math.min(a.voice,b.voice),Math.max(a.voice,b.voice)+1)) {
        for (const e of v.events) {
          if (index===from.bar && compare(e.start,from.start)<0) continue;
          if (index===to.bar && compare(e.start,to.start)>0) break;
          if (e.kind==="rest" && e.hidden && e.id!==a.id && e.id!==b.id) continue;
          ids.push(e.id);
        }
      }
    }
  }
  return {...tip,ids};
}
