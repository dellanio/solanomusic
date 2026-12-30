import type { Project } from "../../core/archive";
import { staffs } from "../../core/model";
import { compare, subtract, sum, type Fraction } from "../../core/time";
import { layoutFor, type SystemRow } from "../../layout/part";
import { missingGlyphs } from "../../layout/glyphs";
import { instrumentFor } from "../music";

type Anchor={ staffId:string; measureId:string; index:number; voiceId:string; start:Fraction };
export type ProofIssue=Anchor & { page:number; message:string; blocking:boolean; title:"score"|"exercise"|"heading"|false; instrument:string };
export type ProofView={part:string; block:string|undefined};
type PositionIndex={events:Map<string,Anchor>; bars:Map<string,Anchor[]>};

function addressBook(project:Project) {
  const events=new Map<string,Anchor>();
  const bars=new Map<string,Anchor[]>();
  for(const staff of staffs(project.score)) {
    const line:Anchor[]=[];
    bars.set(staff.id,line);
    for(const [index,m] of staff.measures.entries()) {
      const basic={staffId:staff.id,measureId:m.id,index};
      line.push({...basic,voiceId:m.voices[0]!.id,start:[0,1]});
      for(const v of m.voices) for(const event of v.events)
        events.set(event.id,{...basic,voiceId:v.id,start:event.start});
    }
  }
  return {events,bars};
}

function locate(el:Element,book:PositionIndex,fallback:Anchor) {
  const id=el.getAttribute("data-owner") ?? el.getAttribute("data-syllable") ??
    el.getAttribute("data-tab-event") ?? el.closest("[data-chord-diagram]")?.getAttribute("data-chord-diagram");
  const anchor=id&&book.events.get(id);
  if(anchor) return anchor;
  const staff=el.closest<HTMLElement>("[data-staff]")?.dataset.staff??fallback.staffId;
  const number=Number(el.closest<HTMLElement>("[data-bar]")?.dataset.bar);
  return book.bars.get(staff)?.[number?number-1:fallback.index] ?? fallback;
}

/** Tempo comum de silêncio entre duas páginas. Em piano, vale a entrada
 * mais cedo e a soltura mais tarde, contando as duas mãos e todas as vozes. */
function turnPause(p:Project,ids:Set<string>,index:number) {
  let before:Fraction|undefined, after:Fraction|undefined;
  for(const line of staffs(p.score)) {
    if(!ids.has(line.id)) continue;
    const bar=line.measures[index-1]!;
    for(const v of bar.voices) {
      const last=[...v.events].reverse().find(e=>e.kind==="note");
      if(!last) continue;
      const left=subtract(bar.pickup??bar.meter,sum([last.start,last.duration]));
      if(!before || compare(left,before)<0) before=left;
    }
    for(const v of line.measures[index]!.voices) {
      const first=v.events.find(e=>e.kind==="note");
      if(first && (!after || compare(first.start,after)<0)) after=first.start;
    }
  }
  if(!before || !after) return;
  const rest=sum([before,after]);
  if(!rest[0]) return "Virada sem descanso entre os compassos";
  if(compare(rest,[1,4])<0) return "Virada com pouco descanso. Há menos de uma semínima de pausa";
}

export function textClipped(el:HTMLElement,style:CSSStyleDeclaration) {
  return el.scrollWidth>el.clientWidth+1 && style.overflowX!=="visible" ||
    el.scrollHeight>el.clientHeight+1 && style.overflowY!=="visible";
}

type Label={el:Element; box:DOMRect};

function intersects(a:DOMRect,b:DOMRect) {
  return Math.min(a.right,b.right)-Math.max(a.left,b.left)>0.12*Math.min(a.width,b.width) &&
    Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>0.18*Math.min(a.height,b.height);
}

/** Separa a inspeção do DOM da geometria musical. Lê a disposição final, sem instrumentar o PDF. */
export function checkProof(host:HTMLElement,p:Project,pages:SystemRow[][],partId:string|undefined,isolated:boolean) {
  const individual=Boolean(partId)||p.score.parts.length===1;
  // isolateExercise compõe o título com o nome da obra quando o bloco não tem nome.
  const pageTitle=isolated && p.layouts.blocks?.[0]?.title ? "exercise" : "score";
  const laterTitle=layoutFor(p,partId).heading ? "heading" : pageTitle;
  const book=addressBook(p);
  const result:ProofIssue[]=[];
  const signatures=new Set<string>();
  const sheets=host.querySelectorAll<HTMLElement>(".paper");
  const seenFaces=new Map<string,string[]>();
  for(const [i,rows] of pages.entries()) {
    const first=rows[0]!;
    const initial=book.bars.get(first.staves[0]!.id)![first.start]!;
    const sheet=sheets[i];
    function issue(where:Anchor,message:string,blocking=false,title:ProofIssue["title"]=false) {
      const key=[i,where.voiceId,...where.start,title,message].join("/");
      if(signatures.has(key)) return;
      signatures.add(key);
      result.push({...where,page:i+1,message,blocking,title,instrument:instrumentFor(p,where.staffId).name});
    }
    if(!sheet || !sheet.querySelector(".staff svg")) {
      issue(initial,"Página vazia ou sem pauta desenhada",true);
      continue;
    }
    if(i>0 && individual && !first.first) {
      const ids=new Set([...first.staves,...pages[i-1]!.at(-1)!.staves].map(s=>s.id));
      const pause=turnPause(p,ids,first.start);
      if(pause) issue(initial,pause);
    }
    const paper=sheet.getBoundingClientRect();
    const footer=sheet.querySelector(".folio")?.getBoundingClientRect();
    const tol=paper.width/700;
    const labels:Label[]=[];
    for(const staff of Array.from(sheet.querySelectorAll(".staff"))) {
      const rect=staff.getBoundingClientRect();
      if(!staff.querySelector("svg")) issue(locate(staff,book,initial),"Pauta sem desenho",true);
      if(rect.bottom>(footer?.top??paper.bottom)+tol || rect.right>paper.right+tol)
        issue(locate(staff,book,initial),"Pauta fora da área de impressão",true);
    }
    const selectors=".piece,.instrument,.part-name,.folio,.exercise-number,.exercise-title,.later-title,.credits,.staff svg text";
    for(const el of Array.from(sheet.querySelectorAll<HTMLElement|SVGTextElement>(selectors))) {
      if(el.closest("defs,.staff-selection,.staff-measures,[data-event-id],[opacity='0']")) continue;
      const svg=el instanceof SVGTextElement;
      const style=getComputedStyle(el);
      if(style.display==="none"||style.visibility==="hidden"||style.opacity==="0") continue;
      const value=el.textContent??"";
      if(!value) continue;
      const anchor=locate(el,book,initial);
      const title=el.classList.contains("piece") ? pageTitle :
        el.classList.contains("later-title") ? laterTitle :
        el.classList.contains("exercise-title") ? "exercise" : false;
      const font=svg || el.classList.contains("part-name")?"body":style.fontWeight==="700"?"title":"subtitle";
      const key=font+" "+value;
      let missing=seenFaces.get(key);
      if(!missing) {
        missing=missingGlyphs(value,font);
        seenFaces.set(key,missing);
      }
      for(const code of missing) issue(anchor,"O PDF não tem “"+String.fromCodePoint(parseInt(code.slice(2),16))+"” (glifo "+code+"). Troque o caractere",true,title);
      if(svg && !el.matches("[data-annotation],[data-syllable],[data-lyric-guide],[data-guide-label]")) continue;
      const rect=el.getBoundingClientRect();
      let bounds=rect;
      if(!svg) {
        const range=document.createRange();
        range.selectNodeContents(el);
        bounds=range.getBoundingClientRect();
      }
      const clipped=!svg && textClipped(el,style);
      if(clipped || bounds.left<paper.left-tol || bounds.right>paper.right+tol ||
         bounds.top<paper.top-tol || bounds.bottom>paper.bottom+tol)
        issue(anchor,"Texto cortado ou fora da página",true,title);
      if(svg && Number(el.getAttribute("data-stretch")??1)<0.7)
        issue(anchor,"Texto muito comprimido. Reduza os compassos por sistema");
      if(svg) {
        // O retângulo tipográfico de Bravura inclui ascendentes invisíveis. Use a caixa de tinta.
        if(el.hasAttribute("data-annotation") && /[\ue000-\uf8ff]/u.test(value)) continue;
        labels.push({el,box:rect});
      }
    }
    labels.sort((a,b)=>a.box.top-b.box.top);
    for(const [pos,{el,box}] of labels.entries()) {
      for(let n=pos+1;n<labels.length;n++) {
        const other=labels[n]!;
        if(other.box.top>=box.bottom) break;
        if(!intersects(box,other.box)) continue;
        const target=other.el.hasAttribute("data-position")?other.el:el;
        issue(locate(target,book,initial),"Colisão de indicações ou de sílabas");
      }
    }
  }
  return result.sort((a,b)=>Number(b.blocking)-Number(a.blocking) || a.page-b.page || a.index-b.index);
}
