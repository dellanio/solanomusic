import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import type { Project } from "../../core/archive";
import { layoutFor, proofPlan } from "../../layout/part";
import type { PageProof, Printable } from "../../workers/export/pdf";
import { ScoreSheet } from "../ScoreSheet";
import { textClipped } from "./checkProof";

const points = 72/25.4;
const ignore = () => {};
const css = (value:string) => parseFloat(value) || 0;
const paints = (value:string) => !["none","transparent","rgba(0, 0, 0, 0)"].includes(value);

function shape(el:SVGGraphicsElement) {
  const n = (attr:string)=>Number(el.getAttribute(attr)??0);
  const x=n("x"),y=n("y"),w=n("width"),h=n("height");
  switch (el.localName) {
    case "rect": return "M"+x+" "+y+"h"+w+"v"+h+"h"+(-w)+"Z";
    case "line": return "M"+n("x1")+" "+n("y1")+"L"+n("x2")+" "+n("y2");
    case "path": return el.getAttribute("d");
    case "polygon":
    case "polyline":return "M"+el.getAttribute("points")+(el.localName==="polygon"?"Z":"");
    case "ellipse":
    case "circle": {
      const rx=el.localName==="circle"?n("r"):n("rx");
      const ry=el.localName==="circle"?rx:n("ry");
      const start=n("cx")-rx;
      return "M"+start+" "+n("cy")+"a"+rx+" "+ry+" 0 1 0 "+2*rx+" 0a"+rx+" "+ry+" 0 1 0 "+(-2*rx)+" 0Z";
    }
    default: throw new Error("Confira o símbolo "+el.localName+" antes da impressão.");
  }
}

/** Extrai o desenho efetivo do VexFlow. Origem do PDF no canto inferior esquerdo. */
export function measureProof(paper:HTMLElement, width:number, height:number, includeFooter=true): PageProof {
  const box=paper.getBoundingClientRect();
  const k=width/box.width;
  const items: Printable[]=[];
  const x0=(x:number)=>(x-box.left)*k;
  const y0=(y:number)=>height-(y-box.top)*k;
  const footer=paper.querySelector<HTMLElement>(".folio")!.getBoundingClientRect();
  const staves=Array.from(paper.querySelectorAll<HTMLElement>(".staff"));
  if (!staves.length || staves.some(s=>!s.querySelector("svg"))) throw new Error("Há uma pauta sem desenho. Confira o conteúdo da página.");
  for (const staff of staves) {
    const rect=staff.getBoundingClientRect();
    const bar=staff.closest<HTMLElement>(".system")?.dataset.bar;
    if (rect.bottom>footer.top || rect.right>box.right+1) {
      throw new Error("Falta espaço no compasso "+bar+". Reduza o tamanho da pauta ou ajuste a quebra de página.");
    }
    if (staff.parentElement?.classList.contains("paired")) {
      items.push({type:"path",d:"M0 0v"+rect.height,matrix:[k,0,0,k,x0(rect.x),y0(rect.y)],stroke:1,fill:false});
    }
    const svg=staff.querySelector("svg")!;
    for (const el of Array.from(svg.querySelectorAll<SVGGraphicsElement>("*"))) {
      if (["g","defs","desc","title"].includes(el.localName) ||
          el.closest("defs,.staff-selection,.staff-measures,[data-event-id],[opacity='0']")) continue;
      const style=getComputedStyle(el);
      if (style.display==="none"||style.visibility==="hidden"||style.opacity==="0") continue;
      const matrix=el.getScreenCTM();
      if (!matrix) throw new Error("Escala de desenho indisponível.");
      const {a,b,c,d,e,f}=matrix;
      if (el instanceof SVGTextElement) {
        const size=css(style.fontSize)*Math.hypot(c,d)*k;
        const value=el.textContent??"";
        const stretch=Number(el.getAttribute("data-stretch")??1);
        let index=0;
        for (const ch of value) {
          if (index>=el.getNumberOfChars()) break;
          const pos=el.getStartPositionOfChar(index).matrixTransform(matrix);
          const code=ch.codePointAt(0)!;
          items.push({type:"text",x:x0(pos.x),y:y0(pos.y),size,value:ch,
            ...(stretch>0 && stretch<1?{stretch}:{}),
            ...(style.fill==="rgb(255, 255, 255)"?{white:true}:{}),
            font:code>=0xe000&&code<=0xf8ff?"music":"body",
            ...(el.hasAttribute("data-tab-event")?{knockout:true}:{})});
          index+=ch.length;
        }
        continue;
      }
      const path=shape(el);
      const fill=el.localName!=="line"&&paints(style.fill)&&style.fillOpacity!=="0";
      const stroke=paints(style.stroke)&&style.strokeOpacity!=="0"?css(style.strokeWidth):0;
      if (!path || (!fill && !stroke)) continue;
      items.push({type:"path",d:path,matrix:[a*k,-b*k,-c*k,d*k,x0(e),y0(f)],fill,stroke,
        ...(style.fill==="rgb(255, 255, 255)"?{white:true}:{})});
    }
  }
  // Usar retângulos das linhas de texto evita incluir botões, foco ou cursor.
  const canvas=document.createElement("canvas").getContext("2d")!;
  const range=document.createRange();
  for (const el of Array.from(paper.querySelectorAll<HTMLElement>(".piece,.instrument,.part-name,.folio,.exercise-number,.exercise-title,.later-title,.credits,.player-cue"))) {
    if (!includeFooter && el.classList.contains("folio")) continue;
    const style=getComputedStyle(el);
    if(textClipped(el,style)) throw new Error("Texto cortado. Confira o título, os créditos e as margens na prova.");
    const size=css(style.fontSize);
    canvas.font=style.fontStyle+" "+style.fontWeight+" "+size+"px "+style.fontFamily;
    const measured=canvas.measureText("Ágj");
    const ascent=measured.fontBoundingBoxAscent ?? size*0.82;
    const descent=measured.fontBoundingBoxDescent ?? size*0.22;
    const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
    for (let node=walker.nextNode();node;node=walker.nextNode()) {
      const value=node.textContent??"";
      let i=0;
      while(i<value.length) {
        const start=i;
        i+=value.codePointAt(i)!>0xffff?2:1;
        range.setStart(node,start);
        range.setEnd(node,i);
        const rect=range.getBoundingClientRect();
        if (!rect.width || !rect.height) continue;
        if (rect.left<box.left-1||rect.right>box.right+1||rect.bottom>box.bottom+1)
          throw new Error("Há um texto fora do papel. Ajuste o tamanho do título ou das margens.");
        items.push({
          type:"text", font:el.matches(".part-name,.player-cue")?"body":style.fontWeight==="700"?"title":"subtitle",
          value:value.slice(start,i),x:x0(rect.left),y:y0(rect.top+(rect.height+ascent-descent)/2),size:size*k,
        });
      }
    }
  }
  return {width,height,items};
}

export async function collectProof(p:Project, partId:string|undefined, signal:AbortSignal, includeFooter=true) {
  signal.throwIfAborted();
  const pages=proofPlan(p,partId);
  const active=partId ? p.score.parts.find(part=>part.id===partId)! : p.score.parts[0]!;
  const layout=layoutFor(p,partId);
  const dims=layout.paper==="Carta"?[215.9,279.4]:[210,297];
  if (layout.landscape) dims.reverse();
  const host=document.createElement("div");
  host.className="proof-host";
  host.inert=true;
  host.setAttribute("aria-hidden","true");
  document.body.append(host);
  const root=createRoot(host);
  try {
    await document.fonts.ready;
    signal.throwIfAborted();
    flushSync(()=>root.render(<ScoreSheet project={p} pages={pages} active={active} partId={partId}
      printing={true} voice={0} cursor={null} selected={[]} onPick={ignore} onStaff={ignore}
      onTitle={ignore} onInstrument={ignore}/>));
    await document.fonts.ready;
    const result: PageProof[]=[];
    for (const el of Array.from(host.querySelectorAll<HTMLElement>(".paper"))) {
      await new Promise<void>(done=>window.setTimeout(done,0));
      signal.throwIfAborted();
      try { result.push(measureProof(el,dims[0]!*points,dims[1]!*points,includeFooter)); }
      catch (error) { throw new Error("Página "+(result.length+1)+". "+(error instanceof Error?error.message:"Erro de impressão.")); }
    }
    if (result.length!==pages.length) throw new Error("A prévia ficou incompleta. Gere a prova novamente.");
    return result;
  } finally {
    root.unmount();
    host.remove();
  }
}
