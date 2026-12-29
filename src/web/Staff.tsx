import type { GuideWord, Extension } from "../layout/lyric-guides";
import { useLayoutEffect, useRef, type DragEvent, type KeyboardEvent, type MouseEvent } from "react";
import type { LabelPosition } from "../core/indications";
import type { Measure, Voice } from "../core/model";
import { dragNote, type MoveNote } from "./input/noteDrag";
import { compare, sum, type Fraction } from "../core/time";
import { isSpacer } from "../layout/piano";
import { beatAt, pitchAt } from "./engrave";
import { byId } from "./catalog";
import type { Instrument } from "../core/instruments/profile";
import type { BarLabel } from "./scoreLabels";
import { activeSymbol, clearTarget, endSymbol, possibleDestination, showTarget } from "./input/symbolDrag";
import { drawRow, highlight, type RowMetric } from "./engraveSvg";

export type StaffProps = {
  measures: Measure[];
  printing?: boolean;
  label?: string;
  metrics?: RowMetric[];
  instrument?: Instrument;
  showTab?: boolean;
  headers?: BarLabel[] | undefined;
  guides?:GuideWord[][] | undefined;
  extensions?:Extension[] | undefined;
  restCounts?:number[] | undefined;
  positions?:LabelPosition[] | undefined;
  staffSize?: number;
  voice: number;
  selected: string[];
  offset: number;
  cursor: { voiceId: string; start: Fraction } | null;
  onMoveNote?: MoveNote | undefined;
  onPick: (
    voiceId: string,
    start: Fraction,
    midi: number,
    eventId: string,
    extend: boolean,
    dropId?: string,
    multiple?: boolean,
    keyboard?: boolean,
  ) => void;
};

type Row = ReturnType<typeof drawRow>;

function describeRow({svg,areas}:Row) {
  // Os nomes das notas, pausas e articulações estão no leitor de eventos.
  // Ocultar somente glifos privados da fonte. Letra, cifra, anotações e
  // rótulos dos diagramas devem continuar acessíveis no próprio desenho.
  for (const text of svg.querySelectorAll("text")) {
    if (!/^[\uE000-\uF8FF]+$/.test(text.textContent?.trim()??"")) continue;
    if (text.getAttribute("font-family")==="Bravura" || text.closest('g[class^="vf-"]'))
      text.setAttribute("aria-hidden","true");
  }
  const changes:string[]=[];
  let previous="";
  for (const [i,{clef,key,measure}] of areas.entries()) {
    const tone=["Dó","Ré","Mi","Fá","Sol","Lá","Si"]["CDEFGAB".indexOf(key[0]!)]??key;
    const sign=key.includes("#")?" sustenido":key.includes("b")?" bemol":"";
    const signature=clef==="percussion"?"":", "+tone+sign+(key.endsWith("m")?" menor":" maior");
    const description=(byId.get("clef-"+clef)?.label??clef)+signature+", "+measure.meter.join("/");
    if (description===previous) continue;
    previous=description;
    changes.push((i?"No "+(i+1)+"º compasso desta linha, ":"")+description);
  }
  svg.setAttribute("aria-label",changes.join(". ")+". Para ler notas e pausas, use Eventos e propriedades.");
}

function eventAt(line: Voice, time: Fraction) {
  return line.events.find(
    (e) => compare(e.start, time) <= 0 && compare(time, sum([e.start, e.duration])) < 0,
  );
}
function realPitch(y: number, area: Row["areas"][number], offset: number) {
  const written = pitchAt(y, area.bottom, area.gap, area.clef, area.key);
  return Math.max(0, Math.min(127, written - offset));
}

function location(row: Row, clientX: number, clientY: number, voice: number, offset: number) {
  const transform = row.svg.getScreenCTM();
  if (!transform) return;
  const { x, y } = new DOMPoint(clientX, clientY).matrixTransform(transform.inverse());
  const area = row.areas.find((a) => a.left <= x && x <= a.right);
  if (!area) return;
  const { measure, start, end, heads } = area;
  const line = measure.voices[voice] ?? measure.voices[0]!;
  const distance = (head: { x: number; y: number }) => Math.hypot(x - head.x, y - head.y);
  const nearest = heads
    .filter(h => h.voiceId===line.id || (h.event.kind==="note" &&
      (h.event.crossStaff || Math.abs(x-h.x)<=9 && Math.abs(y-h.y)<=10)))
    .filter(h=>Math.abs(x-h.x)<=10 && Math.abs(y-h.y)<=13)
    .sort((a,b)=>Number(a.event.kind==="rest")-Number(b.event.kind==="rest") ||
      distance(a)-distance(b) || Number(b.voiceId===line.id)-Number(a.voiceId===line.id))[0];
  if (nearest?.event.kind === "note") {
    return {
      voiceId: nearest.voiceId,
      time: nearest.event.start,
      midi: nearest.midi ?? nearest.event.midi,
      id: nearest.event.id,
    };
  }

  const meter = measure.pickup ?? measure.meter;
  const [beats, unit] = meter;
  const grid: Fraction = (end - start) / beats >= 46 && unit <= 4 ? [beats * 2, unit * 2] : meter;
  const time = beatAt(x, start, end, grid);
  const event = eventAt(line, time);
  const midi = realPitch(y, area, offset);
  if (
    nearest &&
    (nearest.event.tuplet ||
      nearest.event.id !== event?.id ||
      compare(nearest.event.duration, [1, grid[1]]) <= 0)
  ) {
    return { voiceId: line.id, time: nearest.event.start, midi, id: nearest.event.id };
  }
  if (!event) return;
  return { voiceId: line.id, time: event.kind === "note" ? event.start : time, midi, id: event.id };
}

export function Staff(props: StaffProps) {
  const host = useRef<HTMLDivElement>(null);
  const row = useRef<Row | null>(null);
  const endDrag=useRef<(() => void) | undefined>(undefined);
  const ignoreClick=useRef(false);
  const current = useRef(props);
  useLayoutEffect(() => {
    current.current = props;
  });
  // Selection and playback can change without engraving the same score again.
  const notation = JSON.stringify([props.measures, props.voice, props.offset, props.printing, props.instrument, props.metrics, props.staffSize, props.showTab, props.headers, props.restCounts, props.positions, props.guides, props.extensions]);
  useLayoutEffect(() => {
    const node = host.current!;
    let active = true;
    let width = 0;
    const draw = () => {
      if (!active || !node.clientWidth) return;
      const { measures, voice, offset, selected, cursor } = current.current;
      width = node.clientWidth;
      try {
        const { printing, metrics, instrument, staffSize, showTab, headers, restCounts, positions, guides, extensions } = current.current;
        row.current = drawRow(node, measures, voice, offset, printing, metrics, instrument, staffSize, showTab, headers, restCounts, positions, guides, extensions);
        if (!printing) describeRow(row.current);
        highlight(row.current, selected, cursor);
      } catch (error) {
        row.current = null;
        node.textContent = "Não foi possível desenhar esta pauta. Desfaça a última alteração.";
        console.error(error);
      }
    };
    const refresh = () => {
      if (document.fonts.status === "loaded") draw();
      else void document.fonts.ready.then(draw);
    };
    refresh();
    const observer = new ResizeObserver(() => {
      if (width !== node.clientWidth) refresh();
    });
    observer.observe(node);
    return () => {
      active = false;
      endDrag.current?.();
      observer.disconnect();
    };
  }, [notation]);

  useLayoutEffect(() => {
    if (row.current) highlight(row.current, props.selected, props.cursor);
  }, [props.selected, props.cursor]);

  function pick(e: MouseEvent<HTMLDivElement>, command?: string) {
    if (!row.current) return;
    const found = location(row.current, e.clientX, e.clientY, props.voice, props.offset);
    if (!found) return;
    const { voiceId, time, midi, id } = found;
    props.onPick(voiceId, time, midi, id, e.shiftKey, command, e.ctrlKey || e.metaKey);
  }

  function destination(event: DragEvent<HTMLDivElement>, drop: boolean) {
    const data = event.dataTransfer;
    const item = activeSymbol(data,drop);
    const view = row.current;
    if (!view || props.printing || !item) return;
    const hit = location(view,event.clientX,event.clientY,props.voice,props.offset);
    if (!hit) return;
    const target = view.areas.flatMap(a=>a.heads).find(h=>h.event.id===hit.id);
    if (!target || !possibleDestination(item,target.event)) return;
    return {view,item,hit};
  }

  function over(event: DragEvent<HTMLDivElement>) {
    const target = destination(event,false);
    if (!target) {
      if (row.current) clearTarget(row.current.svg);
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect="copy";
    showTarget(target.view.svg,target.hit.id);
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    const target = destination(event,true);
    endSymbol();
    if (target) pick(event,target.item.id);
  }

  function enter(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "Enter" || !row.current || e.repeat) return;
    const { cursor, voice, offset, onPick } = props;
    const { areas } = row.current;
    // A nota transferida mantém a voz da mão de origem, mesmo ao lado
    // de outra voz no mesmo instante. Ignorar as pausas só de desenho.
    const active = cursor && areas.find(a=>a.measure.voices.some(v=>{
      if (v.id!==cursor.voiceId) return false;
      const item=eventAt(v,cursor.start);
      return item && !isSpacer(item);
    }));
    const area = active ?? areas[0];
    if (!area) return;
    const line = active?.measure.voices.find(v=>v.id===cursor?.voiceId)
      ?? area.measure.voices[voice] ?? area.measure.voices[0]!;
    const start: Fraction = active && cursor ? cursor.start : [0, 1];
    const event = eventAt(line, start);
    if (!event) return;
    e.preventDefault();
    const pitch = realPitch(area.bottom - 2 * area.gap, area, offset);
    onPick(line.id, start, event.kind === "note" ? event.midi : pitch, event.id, e.shiftKey, undefined, false, true);
  }

  return (
    <div
      ref={host}
      className="staff"
      role="group"
      tabIndex={0}
      aria-label={`Pauta, voz ${props.voice + 1}${props.label ? " · " + props.label : ""}`}
      style={{ width: "100%", minWidth: 0, cursor: "crosshair", userSelect: "none" }}
      onPointerDown={event=>{
        if(!event.isPrimary) return;
        ignoreClick.current=false;
        endDrag.current?.();
        const id=props.selected.length===1 ? props.selected[0] : undefined;
        if(id && row.current && props.onMoveNote && !props.printing)
          endDrag.current=dragNote(event,row.current,id,props.offset,props.onMoveNote,()=>{
            ignoreClick.current=true;
          });
      }}
      onClick={event=>{if(!ignoreClick.current) pick(event);}}
      onKeyDown={enter}
      onDragOver={over}
      onDragLeave={event=>{
        if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
        if (row.current) clearTarget(row.current.svg);
      }}
      onDrop={drop}
    />
  );
}
