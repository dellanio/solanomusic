import type { PointerEvent as Press } from "react";
import type { Area } from "../engraveSvg";
import { degree, spelled } from "./scale";

export type MoveNote = (id:string, pitch:number) => void;

function ghost(svg:SVGSVGElement,x:number,y:number,label:string) {
  const ns="http://www.w3.org/2000/svg";
  const group=document.createElementNS(ns,"g");
  group.setAttribute("data-pitch-ghost","");
  group.setAttribute("pointer-events","none");
  group.setAttribute("aria-hidden","true");
  group.setAttribute("transform","translate("+x+" "+y+")");
  const note=document.createElementNS(ns,"ellipse");
  note.setAttribute("rx","6.7");
  note.setAttribute("ry","4.6");
  note.setAttribute("fill","#005fcc");
  note.setAttribute("stroke","white");
  note.setAttribute("transform","rotate(-18)");
  const box=document.createElementNS(ns,"rect");
  const left=x+72>svg.viewBox.baseVal.width?-68:12;
  for(const [name,value] of Object.entries({x:left,y:-13,width:56,height:26,rx:5,fill:"#005fcc"}))
    box.setAttribute(name,String(value));
  const text=document.createElementNS(ns,"text");
  text.textContent=label;
  for(const [name,value] of Object.entries({x:left+28,y:5,"text-anchor":"middle",fill:"white",
    "font-size":"14","font-weight":"600","font-family":"Inter, sans-serif"}))
    text.setAttribute(name,String(value));
  group.append(note,box,text);
  svg.append(group);
  return group;
}

/** A cabeça deve já estar selecionada quando o gesto começa. A rolagem com
 * o dedo é nativa. O painel de eventos oferece a mesma edição por toque. */
export function dragNote(
  down:Press<HTMLDivElement>, row:{svg:SVGSVGElement;areas:Area[]},
  id:string, offset:number, finish:MoveNote, consume:()=>void,
) {
  if (!down.isPrimary || down.button!==0 || down.pointerType==="touch" ||
      down.shiftKey || down.altKey || down.ctrlKey || down.metaKey) return;
  if (!(down.target instanceof SVGElement) || down.target.dataset.eventId!==id) return;
  const {svg,areas}=row;
  const area=areas.find(a=>a.heads.some(h=>h.event.id===id));
  const head=area?.heads.find(h=>h.event.id===id);
  if (!area || !head || head.event.kind!=="note" || head.event.extra?.length ||
      head.event.crossStaff || head.event.hit || area.clef==="percussion") return;
  const host:HTMLDivElement=down.currentTarget;
  const pointer=down.pointerId;
  const initial=svg.getScreenCTM();
  if(!initial) return;
  const origin=new DOMPoint(down.clientX,down.clientY).matrixTransform(initial.inverse());
  const written=head.event.midi+offset;
  const events=new AbortController();
  const {signal}=events;
  let preview:SVGGElement|undefined;
  let moved=false;

  function stop() {
    events.abort();
    preview?.remove();
    if (host.hasPointerCapture(pointer)) host.releasePointerCapture(pointer);
  }
  const candidate=(e:PointerEvent)=>{
    if(e.pointerId!==pointer) return;
    const matrix=svg.getScreenCTM();
    if(!matrix || !svg.isConnected) return;
    const at=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
    const dy=at.y-origin.y;
    const dx=at.x-origin.x;
    if(Math.hypot(dx,dy)>=3 && !moved) {
      moved=true;
      consume();
    }
    if(!moved || Math.abs(dx)>22 || document.elementFromPoint(e.clientX,e.clientY)?.closest(".staff")!==host) return;
    const step=Math.round(-2*dy/area.gap);
    if(!step) return;
    const pitch=degree(written,area.key,step);
    if(pitch<0 || pitch>127 || pitch-offset<0 || pitch-offset>127 || pitch===written) return;
    return {pitch, y:head.y-step*area.gap/2};
  };
  host.setPointerCapture(pointer);
  host.addEventListener("pointermove",e=>{
    if(e.pointerId!==pointer) return;
    const change=candidate(e);
    preview?.remove();
    if(change) preview=ghost(svg,head.x,change.y,spelled(change.pitch,area.key).label);
  },{signal});
  host.addEventListener("pointerup",e=>{
    if (e.pointerId!==pointer) return;
    const change=candidate(e);
    stop();
    if(change) finish(id,change.pitch-offset);
  },{signal});
  host.addEventListener("pointercancel",stop,{signal});
  host.addEventListener("lostpointercapture",stop,{signal});
  window.addEventListener("blur",stop,{signal});
  window.addEventListener("resize",stop,{signal});
  document.addEventListener("keydown",e=>{
    stop();
    if(e.key==="Escape") { consume(); e.preventDefault(); e.stopImmediatePropagation(); }
  },{signal,capture:true});
  return stop;
}
