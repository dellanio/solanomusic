import { diagramGeometry, type ChordDiagramData } from "../core/harmony";
import type { MusicEvent } from "../core/model";

const ink = "#171b1a";
const ns = "http://www.w3.org/2000/svg";
type Parent = SVGSVGElement | SVGGElement;
type Attributes = Record<string, number | string>;

function add<K extends keyof SVGElementTagNameMap>(host: Parent, tag: K, attrs: Attributes) {
  const node = document.createElementNS(ns, tag);
  node.setAttribute("pointer-events", "none");
  node.setAttribute("stroke", "none");
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  host.append(node);
  return node;
}

function label(host: Parent, x:number, y:number, content: string, attrs: Attributes = {}) {
  const t = add(host, "text", {
    x, y, fill:ink, "text-anchor":"middle", "font-family":"Inter, sans-serif", "font-size":14, ...attrs,
  });
  t.textContent = content;
  return t;
}

/** O desenho usa as mesmas coordenadas do formulário. Todos os sinais são
 * primitivas vetoriais compreendidas também pelo exportador de prova. */
export function diagramOnStaff(svg:SVGSVGElement, data:ChordDiagramData, id:string,
                               x:number, base:number, left:number, right:number) {
  const g = diagramGeometry(data);
  const scale = Math.min(0.42, 92 / g.height, Math.max(28, right-left-4) / g.width);
  const dx = Math.max(left+2, Math.min(x-g.width*scale/2, right-2-g.width*scale));
  const dy = base - g.height*scale;
  const host = add(svg, "g", {
    "data-chord-diagram":id, "aria-label":g.label, role:"img",
    transform:"translate("+dx+" "+dy+") scale("+scale+")",
  });
  const line=(x1:number,y1:number,x2:number,y2:number,stroke=1.5)=>
    add(host,"line",{x1,y1,x2,y2,stroke:ink,"stroke-width":stroke,"stroke-linecap":"round"});
  const circle=(cx:number,cy:number,r:number,open=false)=>
    add(host,"circle",{cx,cy,r,stroke:ink,"stroke-width":2,fill:open?"none":ink});
  const digit=(x:number,y:number,n:number)=>label(host,x,y+5,String(n),{fill:"#fff","font-size":14});
  line(g.left,g.top,g.right,g.top,data.firstFret===1 ? 5 : 1.5);
  for(const row of g.rows) line(g.left,row.y+g.step/2,g.right,row.y+g.step/2);
  label(host,14,g.rows[0]!.y+5,String(data.firstFret)+"ª");
  for(const col of g.columns) {
    line(col.x,g.top,col.x,g.bottom);
    if (col.fret===0) circle(col.x,g.headerY,5,true);
    if (col.fret===null) {
      line(col.x-5,g.headerY-5,col.x+5,g.headerY+5,2);
      line(col.x-5,g.headerY+5,col.x+5,g.headerY-5,2);
    }
  }
  const bar=g.barre;
  if (bar) line(bar.x1,bar.y,bar.x2,bar.y,18);
  for(const dot of g.dots) {
    circle(dot.x,dot.y,9);
    if (dot.finger && !(bar && dot.y===bar.y && dot.x>=bar.x1 && dot.x<=bar.x2))
      digit(dot.x,dot.y,dot.finger);
  }
  if(bar) digit((bar.x1+bar.x2)/2,bar.y,bar.finger);
  if(data.capo) label(host,g.width/2,-5,"Capo "+data.capo,{"font-size":17});
  return dy - (data.capo ? 21 : 12);
}

type Anchor = {event:MusicEvent; voice:number; x:number};
type Syllable = {id:string; value:string; x:number};
type Lane = {voice:number; number:number; syllables:Syllable[]};

/** Uma linha de base por voz e estrofe. Um melisma que começa antes da
 * quebra volta à margem útil e prossegue até o centro da última nota. */
export function versesOnStaff(svg:SVGSVGElement, anchors:Anchor[], left:number, right:number, bottom:number) {
  const lanes=new Map<string,Lane>();
  for (const {voice,event,x} of anchors) {
    if (event.kind!=="note") continue;
    const verses=event.lyrics?.length ? event.lyrics : event.lyric ? [event.lyric] : [];
    verses.forEach((value,index)=>{
      if(!value)return;
      const key=voice+"-"+index;
      let lane=lanes.get(key);
      if(!lane) {
        lane={voice,number:index+1,syllables:[]};
        lanes.set(key,lane);
      }
      lane.syllables.push({id:event.id,value,x});
    });
  }
  if (!lanes.size) return bottom;
  let y=bottom+6;
  for (const lane of [...lanes.values()].sort((a,b)=>a.voice-b.voice || a.number-b.number)) {
    const first=lane.syllables[0]!;
    const start=Math.max(19,Math.min(left-7,first.x-24));
    label(svg,start-6,y,lane.number+".",{"font-size":12,"text-anchor":"end","data-verse-number":lane.number});
    let previous=start, lastLine:SVGLineElement|undefined;
    for (const [i,entry] of lane.syllables.entries()) {
      const next=lane.syllables[i+1];
      if (entry.value==="_") {
        const until=Math.min(right-2,entry.x+7);
        if (lastLine) lastLine.setAttribute("x2",String(until));
        else lastLine=add(svg,"line",{x1:Math.min(previous+3,until-5),x2:until,y1:y+2,y2:y+2,
          stroke:ink,"stroke-width":1,"data-melisma":entry.id});
        previous=until;
        continue;
      }
      lastLine=undefined;
      const hyphen=entry.value.endsWith("-");
      const content=hyphen ? entry.value.slice(0,-1) : entry.value;
      const t=label(svg,entry.x,y,content,{"data-syllable":entry.id,"data-verse":lane.number});
      const measured=t.getComputedTextLength();
      const from=previous+3;
      const to=next ? (entry.x+next.x)/2 - (hyphen ? 5 : 1) : right-2;
      const width=Math.max(1,Math.min(measured,to-from));
      if (measured>width) {
        t.setAttribute("textLength",String(width));
        t.setAttribute("lengthAdjust","spacingAndGlyphs");
      }
      const center=Math.max(from+width/2,Math.min(entry.x,to-width/2));
      t.setAttribute("x",String(center));
      previous=center+width/2;
      if (hyphen) {
        const middle=next ? (entry.x+next.x)/2 : Math.min(previous+9,right-3);
        label(svg,middle,y,"-",{"data-hyphen":entry.id});
        previous=middle+3;
      }
    }
    y+=18;
  }
  return y-8;
}

export type BarLabel={number?:number; bpm?:number};
export function barLabels(svg:SVGSVGElement, labels:BarLabel[]|undefined, lefts:number[], top:number) {
  if (!labels?.some(label=>label.number!==undefined || label.bpm!==undefined)) return top;
  for (const [index,info] of labels.entries()) {
    const x=lefts[index];
    if (x===undefined) continue;
    if (info.number!==undefined) label(svg,x+2,top-3,String(info.number),{
      "data-bar-number":info.number, "text-anchor":"start", "font-size":12,
    });
    if (info.bpm!==undefined) label(svg,x+(info.number===undefined ? 2 : 12+String(info.number).length*8),
      top-3,"♩ = "+info.bpm,{"data-tempo-mark":info.bpm,"text-anchor":"start","font-size":14});
  }
  return top-22;
}
