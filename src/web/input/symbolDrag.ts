import type { Command } from "../catalog";
import type { MusicEvent } from "../../core/model";

// O navegador não deixa ler os dados da transferência durante o sobrevoo.
// Só uma sessão iniciada por uma paleta neste documento pode editar a pauta.
const mime = "application/x-solanomusic-symbol";
let current: Command | undefined;
let preview: SVGRectElement | undefined;

export function startSymbol(item: Command, data: DataTransfer) {
  endSymbol();
  data.effectAllowed = "copy";
  data.setData(mime,item.id);
  current = item;
  document.addEventListener("dragend",endSymbol,{once:true});
  window.addEventListener("blur",endSymbol,{once:true});
}

export function clearTarget(svg?: SVGSVGElement) {
  if (!preview || (svg && preview.ownerSVGElement!==svg)) return;
  preview.remove();
  preview = undefined;
}

export function endSymbol() {
  document.removeEventListener("dragend",endSymbol);
  window.removeEventListener("blur",endSymbol);
  current = undefined;
  clearTarget();
}

export function activeSymbol(data: DataTransfer, drop: boolean) {
  if (current && data.types.includes(mime) && (!drop || data.getData(mime)===current.id))
    return current;
}

export function possibleDestination(tool: Command, event: MusicEvent) {
  if (event.kind==="note") return true;
  if (["head","stem","accidental"].includes(tool.kind)) return false;
  if (tool.kind==="text" && tool.value==="lyric") return false;
  return !(tool.kind==="mark" && (tool.value==="tie" || tool.value==="slur"));
}

export function showTarget(svg: SVGSVGElement, id: string) {
  if (preview?.ownerSVGElement===svg && preview.dataset.dropTarget===id) return;
  clearTarget();
  const head=svg.querySelector<SVGRectElement>('[data-event-id="'+CSS.escape(id)+'"]');
  if(!head) return;
  const frame=document.createElementNS("http://www.w3.org/2000/svg","rect");
  const {x,y,width,height}=head.getBBox();
  const attrs={
    x:x-5, y:y-5, width:width+10, height:height+10, rx:6,
    stroke:"#005fcc", "stroke-width":2, "stroke-dasharray":"5 2",
    fill:"#005fcc", "fill-opacity":.13, "pointer-events":"none",
    "aria-hidden":"true","data-drop-target":id,
  };
  for (const [name,value] of Object.entries(attrs)) frame.setAttribute(name,String(value));
  svg.append(frame);
  preview=frame;
}
