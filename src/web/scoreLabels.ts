import type { GuideWord, Extension } from "../layout/lyric-guides";
import type { EndingSpan } from "../core/play/route";
import { quarter, tempoUnits } from "../core/play/tempo";
import type { Fraction } from "../core/time";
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
type Lane = {voice:number; number:number; syllables:Syllable[]; guide?:{tag:string; source:string}};

/** Uma linha de base por voz e estrofe. Um melisma que começa antes da
 * quebra volta à margem útil e prossegue até o centro da última nota. */
export function versesOnStaff(svg:SVGSVGElement, anchors:Anchor[], left:number, right:number, bottom:number,
                              support:(GuideWord&{x:number})[]=[], extensions:Extension[]=[]) {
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
  for(const word of support) {
    const key="ref-"+word.lane;
    let lane=lanes.get(key);
    if(!lane) {
      lane={voice:8+word.lane,number:word.verse,syllables:[],guide:{tag:word.tag,source:word.source}};
      lanes.set(key,lane);
    }
    lane.syllables.push({id:word.eventId,value:word.value,x:word.x});
  }
  if (!lanes.size) return bottom;
  let y=bottom+6;
  for (const lane of [...lanes.values()].sort((a,b)=>a.voice-b.voice || a.number-b.number)) {
    const first=lane.syllables[0]!;
    const start=Math.max(lane.guide?58:19,Math.min(left-7,first.x-24));
    const prefix=label(svg,start-6,y,lane.guide?.tag??lane.number+".",{
      "font-size":lane.guide?11:12,"text-anchor":"end",
      ...(lane.guide?{"data-guide-label":lane.guide.source,"aria-label":"Referência de "+lane.guide.source}
          :{"data-verse-number":lane.number})
    });
    const available=start-8;
    const length=prefix.getComputedTextLength();
    if(length>available) {
      prefix.setAttribute("textLength",String(available));
      prefix.setAttribute("lengthAdjust","spacingAndGlyphs");
      prefix.setAttribute("data-stretch",String(available/length));
    }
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
      const t=label(svg,entry.x,y,content,{
        ...(lane.guide?{"data-lyric-guide":entry.id,"data-owner":entry.id}:{"data-syllable":entry.id}),
        "data-verse":lane.number
      });
      const measured=t.getComputedTextLength();
      const from=previous+3;
      const to=next ? (entry.x+next.x)/2 - (hyphen ? 5 : 1) : right-2;
      const width=Math.max(1,Math.min(measured,to-from));
      if (measured>width) {
        t.setAttribute("data-stretch",String(width/measured));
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
    const last=lane.syllables.at(-1)!;
    if(extensions.some(ex=>ex.id===last.id && ex.verse===lane.number)) {
      const edge=right-2;
      const segment=lastLine??add(svg,"line",{x1:Math.min(previous+3,edge-4),y1:y+2,y2:y+2,
        stroke:ink,"stroke-width":1});
      segment.setAttribute("x2",String(edge));
      segment.setAttribute("data-extend-through",last.id);
      segment.setAttribute("data-verse",String(lane.number));
    }
    y+=18;
  }
  return y-8;
}

export type BarLabel = {
  number?:number; bpm?:number; unit?:Fraction; target?:number; ending?:EndingSpan;
};

/** Símbolo vetorial de metrônomo, inclusive em máquinas sem fonte musical. */
function tempoGlyph(svg:SVGSVGElement, info:BarLabel, x:number, y:number, width:number) {
  const unit=info.unit??quarter;
  const [n]=unit;
  const type=tempoUnits.find(t=>t.value.join("/")===unit.join("/"))!;
  const value=String(info.bpm)+(info.target ? " → "+info.target : "");
  const group=add(svg,"g",{
    "data-tempo-mark":info.bpm!, "data-unit":unit.join("/"), "data-target":info.target??"",
    role:"img","aria-label":type.name+" a "+value+" bpm",
  });
  // Um símbolo com dois números pode ser mais largo que uma anacruse.
  const scale=Math.min(1,Math.max(0.68,width/(35+8*value.length)));
  group.setAttribute("transform","translate("+x+" "+y+") scale("+scale+")");
  const hollow=type.xml==="whole" || type.xml==="half";
  add(group,"ellipse",{cx:5,cy:-3,rx:4,ry:2.7,fill:hollow?"none":ink,
    transform:"rotate(-20 5 -3)",stroke:ink,"stroke-width":1.5});
  if (type.xml!=="whole") add(group,"line",{x1:9,x2:9,y1:-4,y2:-18,stroke:ink,"stroke-width":1.4});
  const flags=type.xml==="16th"?2:type.xml==="eighth"?1:0;
  for(let i=0;i<flags;i++) {
    const y=-18+5*i;
    add(group,"path",{d:"M9 "+y+" q8 4 5 11 q0 -6 -5 -8 Z",fill:ink});
  }
  if(n===3) add(group,"circle",{cx:14,cy:-3,r:1.45,fill:ink});
  label(group,18,-1,"= "+value,{"font-size":14,"text-anchor":"start"});
}

export function barLabels(svg:SVGSVGElement, labels:BarLabel[]|undefined, lefts:number[], top:number,
                          right=svg.viewBox.baseVal.width) {
  if (!labels?.length) return top;
  if (labels.some(label=>label.ending)) {
    top-=24;
    for (const [index,info] of labels.entries()) {
      if (!info.ending) continue;
      const {number,edge}=info.ending;
      const x=lefts[index]!,end=lefts[index+1]??right;
      const host=add(svg,"g",{"data-ending":number+"-"+edge,role:"img","aria-label":"Casa "+number});
      const line=(a:number,b:number,c:number,d:number)=>
        add(host,"line",{x1:a,y1:b,x2:c,y2:d,stroke:ink,"stroke-width":1.4});
      line(x,top+2,end,top+2);
      if (edge==="start" || edge==="single") {
        line(x,top+2,x,top+20);
        label(host,x+6,top+17,number+".",{"text-anchor":"start","font-weight":650});
      }
      if (edge==="end" || (edge==="single" && number===1)) line(end,top+2,end,top+20);
    }
  }
  if (!labels.some(label=>label.number!==undefined || label.bpm!==undefined)) return top;
  for (const [index,info] of labels.entries()) {
    const x=lefts[index];
    if (x===undefined) continue;
    if (info.number!==undefined) label(svg,x+2,top-3,String(info.number),{
      "data-bar-number":info.number, "text-anchor":"start", "font-size":12,
    });
    if (info.bpm!==undefined) {
      const left=x+(info.number===undefined ? 2 : 12+String(info.number).length*8);
      tempoGlyph(svg,info,left,top-3,(lefts[index+1]??right)-left-4);
    }
  }
  return top-25;
}
