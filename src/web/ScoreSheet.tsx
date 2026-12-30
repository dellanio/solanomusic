import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Project } from "../core/archive";
import { staffs, type Staff } from "../core/model";
import { catalog, type Instrument } from "../core/instruments/profile";
import { endingSpans } from "../core/play/route";
import { quarter } from "../core/play/tempo";
import type { Fraction } from "../core/time";
import { effectivePositions } from "../layout/positions";
import { layoutFor, type SystemRow } from "../layout/part";
import { Staff as MusicStaff, type StaffProps } from "./Staff";
import { rowMetrics } from "./engraveSvg";
import { instrumentFor } from "./music";
import { withVisible } from "./accessibleName";
import "./score-sheet.css";

// As obras do primeiro formato podem conter só nome, ID e transposição.
// Usar o rótulo do catálogo apenas na tela, sem completar a ficha gravada.
function staffLabel(instrument: Instrument, printing: boolean) {
  const { abbr, name, version, id, writtenOffset } = instrument;
  if (abbr || printing || version !== undefined) return abbr ?? name;
  const entry = catalog.find(item => item.id === id && item.writtenOffset === writtenOffset &&
    (item.name === name || item.aliases?.includes(name)));
  return entry?.abbr ?? name;
}

type Props = {
  project: Project;
  pages: SystemRow[][];
  partId?: string | undefined;
  active: Staff;
  selected: string[];
  cursor: StaffProps["cursor"];
  voice: number;
  printing: boolean;
  onPick: StaffProps["onPick"];
  onMoveNote?: StaffProps["onMoveNote"];
  onStaff: (id: string, measure: number) => void;
  onTitle: () => void;
  onInstrument: () => void;
};

type SlotProps = {
  index:number;
  className:string;
  style:CSSProperties;
  deferred:boolean;
  selected:boolean;
  rows:SystemRow[];
  children:()=>ReactNode;
};

/** Guarda o espaço das folhas fora da tela. A impressão sempre monta a obra inteira. */
function PageSlot({index,className,style,deferred,selected,rows,children}:SlotProps) {
  const ref=useRef<HTMLElement>(null);
  const [near,setNear]=useState(index===0);
  const [focus,setFocus]=useState(false);
  const [measured,setMeasured]=useState(0);
  const mounted=!deferred || near || selected || focus;
  useLayoutEffect(()=>{
    if (!deferred) return;
    const node=ref.current!;
    if (typeof IntersectionObserver==="undefined") {
      setNear(true);
      return;
    }
    const observer=new IntersectionObserver(entries=>{
      const entry=entries.at(-1);
      if (!entry) return;
      if (!entry.isIntersecting) {
        const height=node.getBoundingClientRect().height;
        if (height>0) setMeasured(height);
      }
      setNear(entry.isIntersecting);
    },{root:node.closest(".workspace"),rootMargin:"120px 0px"});
    observer.observe(node);
    return ()=>observer.disconnect();
  },[deferred]);
  const last=rows.at(-1)!;
  return <article ref={ref} className={className} aria-label={"Página "+(index+1)}
    data-first-bar={rows[0]!.start+1} data-last-bar={last.start+last.measures.length}
    tabIndex={mounted?undefined:0}
    onFocusCapture={()=>{ if (deferred) setFocus(true); }}
    onBlurCapture={event=>{
      if (!event.currentTarget.contains(event.relatedTarget)) setFocus(false);
    }}
    style={!mounted && measured?{...style,height:measured}:style}>
    {mounted?children():<span className="folio">{index+1}</span>}
  </article>;
}

export function ScoreSheet({
  project:p,pages,partId,active,selected,cursor,voice,printing,onPick,onMoveNote,onStaff,onTitle,onInstrument,
}: Props) {
  const layout = layoutFor(p,partId);
  const multi = p.score.parts.length > 1 && !partId;
  const positions=effectivePositions(p,partId);
  const byEvent=new Map<string,typeof positions>();
  for (const a of positions) {
    const list=byEvent.get(a.eventId)??[];
    list.push(a);byEvent.set(a.eventId,list);
  }
  const instrument = instrumentFor(p,active.id);
  const bars=p.score.parts[0]!.measures;
  let currentNumber:number | undefined;
  const endings=endingSpans(p.score,p.layouts.breaks);
  const starts=new Set(p.layouts.breaks);
  const lines=staffs(p.score);
  let unit:Fraction=p.layouts.tempoUnit ?? quarter;
  let rate=p.layouts.bpm ?? 96;
  const headers=bars.map((bar,index)=>{
    const first=index===0 || starts.has(bar.id);
    if (first) {
      currentNumber=undefined;
      unit=p.layouts.tempoUnit ?? quarter;
      rate=p.layouts.bpm ?? 96;
    }
    const mark=lines.find(line=>line.measures[index]?.bpm!==undefined)?.measures[index];
    const target=lines.find(line=>line.measures[index]?.tempoTo!==undefined)?.measures[index]?.tempoTo;
    if (mark?.bpm!==undefined) {
      rate=mark.bpm;
      unit=mark.tempoUnit ?? quarter;
    }
    const ending=endings.get(index);
    if (bar.startNumber!==undefined) currentNumber=bar.startNumber;
    const result={
      ...(currentNumber!==undefined && !layout.hideNumbers ? {number:currentNumber} : {}),
      ...(mark || target || (first && (p.layouts.tempoUnit || (p.layouts.bpm && p.layouts.bpm!==96)))
        ? {bpm:rate,unit} : {}),
      ...(target!==undefined ? {target} : {}),
      ...(ending ? {ending} : {}),
    };
    if (target!==undefined) rate=target;
    if (currentNumber!==undefined) currentNumber++;
    return result;
  });
  const subtitle = multi ? printing && layout.studyParts ? "Grade de estudo" : "Grade geral" : instrument.name;
  const dimensions = layout.paper === "Carta" ? [215.9,279.4] : [210,297];
  const [width,height] = layout.landscape ? dimensions.reverse() : dimensions;
  const style = {
    "--paper-width": width+"mm",
    "--paper-height": height+"mm",
    "--paper-margin": (layout.margin ?? 15)+"mm",
    "--sheet-ratio": height!/width!,
    "--score-margin": (layout.margin ?? 15) / width! * 100+"%",
    "--score-gap": (layout.systemGap ?? 4) + "mm",
    "--staff-gap": (layout.staffGap ?? 2) + "mm",
  } as CSSProperties;
  return <>
    {printing && <style>{"@page { size: "+width+"mm "+height+"mm; margin:0 }"}</style>}
    {pages.map((rows, index) => (
      <PageSlot key={index} index={index} rows={rows} style={style}
        className={"paper"+(multi ? " grade" : "")+(printing?" proof vertical-"+(layout.align??"top"):"")}
        deferred={!printing && pages.length>4}
        selected={Boolean(cursor && rows.some(row=>row.staves.some(s=>s.measures.some(m=>
          m.voices.some(v=>v.id===cursor.voiceId)))))}>
        {()=><>
        {index === 0 ? <div className="score-title">
          <button className="piece" onClick={onTitle}>{p.score.title}</button>
          <button className="instrument" onClick={onInstrument}>
            {subtitle}{p.layouts.view === "concert" ? " · som real" : ""}
          </button>
          {(p.layouts.composer || p.layouts.arranger) && <div className="credits">
            {[p.layouts.composer,p.layouts.arranger && "Arr. "+p.layouts.arranger].filter(Boolean).join(" · ")}
          </div>}
        </div> : <h2 className="later-title">{layout.heading || p.score.title}</h2>}
        <div className="systems">
          {rows.map(row => {
            const metrics = rowMetrics(row.staves.map(s => s.measures));
            return <section key={row.measures[0]!.id} data-bar={row.start + 1} className="system">
              {row.first && !layout.hideNumbers && <span className="exercise-number">{row.group + 1}.</span>}
              {row.first && p.layouts.blocks?.[row.group]?.title &&
                (p.layouts.blocks.length>1 || p.layouts.blocks[row.group]!.title!==p.score.title) &&
                <span className="exercise-title">{p.layouts.blocks[row.group]!.title}</span>}
              {row.cues?.map((label,i)=><span key={"cue-"+i} className="player-cue">{label}</span>)}
              {row.staves.map((staff,index) => {
                const label = staffLabel(staff.instrument, printing);
                const grand = staff.lower || row.staves[index+1]?.partId === staff.partId;
                const title = staff.instrument.name + (grand ? staff.lower ? " · esquerda" : " · direita" : "");
                const short = staff.lower ? "M.E." : grand && !multi ? "M.D." : label;
                const shown = staff.measures[0]!.voices[voice] ? voice : 0;
                return <div className={"part-line"+(grand?" paired":"")} key={staff.id} data-staff={staff.id}>
                  {(multi || grand) && <button type="button" className="part-name"
                    data-full-name={label === staff.instrument.name || undefined}
                    aria-label={withVisible("Selecionar "+title, short)} aria-pressed={active.id===staff.id}
                    onClick={()=>onStaff(staff.id,row.start)} title={title}>
                    {short}
                  </button>}
                  <MusicStaff measures={staff.measures} printing={printing}
                    label={title} metrics={metrics} instrument={staff.instrument}
                    restCounts={row.slots?.map(s=>s.length)}
                    guides={index===0?row.guides:undefined}
                    extensions={row.extensions}
                    positions={byEvent.size?staff.measures.flatMap(m=>m.voices.flatMap(v=>
                      v.events.flatMap(e=>byEvent.get(e.id)??[]))):undefined}
                    headers={index===0 ? row.slots?.map(s=>headers[s.index]!) ??
                      headers.slice(row.start,row.start+row.measures.length) : []}
                    staffSize={layout.staffSize ?? 7} showTab={layout.showTab !== false}
                    selected={selected} cursor={cursor} voice={shown}
                    offset={staff.offset} onPick={onPick} onMoveNote={onMoveNote}/>
                </div>;
              })}
            </section>;
          })}
        </div>
        <span className="folio">{layout.footer && layout.footer + " · "}{index + 1}</span>
        </>}
      </PageSlot>
    ))}
  </>;
}
