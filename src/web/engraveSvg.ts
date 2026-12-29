import type { GuideWord, Extension } from "../layout/lyric-guides";
import {
  Accidental,
  Articulation,
  BarlineType,
  Beam,
  Curve,
  Dot,
  Formatter,
  Fraction as VFDuration,
  GraceNote,
  GraceNoteGroup,
  Modifier,
  Ornament,
  Renderer,
  Stave,
  StaveHairpin,
  StaveLine,
  StaveNote,
  StaveTie,
  Stroke,
  Tremolo,
  Tuplet,
  Voice,
  VoltaType,
  type RenderContext,
} from "vexflow/bravura";
import { barLabels, diagramOnStaff, versesOnStaff, type BarLabel } from "./scoreLabels";
import { positionKey, type LabelPosition } from "../core/indications";
import { beamRuns } from "../core/beaming";
import { transposeChord } from "../core/harmony";
import { tabForHeads } from "./ensemble/tablature";
import type { Instrument } from "../core/instruments/profile";
import type { Measure, MusicEvent } from "../core/model";
import { compare, sum, type Fraction } from "../core/time";
import { byId } from "./catalog";
import { isSpacer } from "../layout/piano";
import { fifths, restDurations, safeClef, safeKey, spellPitch, writtenDuration } from "./engrave";

export type Head = {
  event: MusicEvent;
  voiceId: string;
  x: number;
  y: number;
  midi: number | undefined;
  element: SVGElement;
};
export type Area = {
  measure: Measure;
  clef: string;
  key: string;
  left: number;
  right: number;
  start: number;
  end: number;
  bottom: number;
  gap: number;
  heads: Head[];
};
type Item = { note: StaveNote; event: MusicEvent; voiceId: string; labels: string[] };
const barTypes = {
  single: BarlineType.SINGLE,
  double: BarlineType.DOUBLE,
  end: BarlineType.END,
  repeatStart: BarlineType.SINGLE,
  repeatEnd: BarlineType.REPEAT_END,
  repeatBoth: BarlineType.REPEAT_BOTH,
};
const articulations = new Map(
  Object.entries({
    accent: "a>",
    staccato: "a.",
    tenuto: "a-",
    marcato: "a^",
    staccatissimo: "av",
    fermata: "a@",
    upBow: "a|",
    downBow: "am",
    harmonic: "ah",
    stopped: "a+",
    snapPizz: "ao",
  }),
);
const ornaments = new Map(
  Object.entries({
    trill: "tr",
    mordent: "mordent",
    invertedMordent: "mordentInverted",
    turn: "turn",
    invertedTurn: "turnInverted",
    bend: "bend",
  }),
);
const spans = new Set(["slur", "tie", "crescendo", "diminuendo", "glissando"]);
const restKeys: Record<string, [string, string]> = {
  treble: ["b/4", "d/5"],
  bass: ["d/3", "f/3"],
  alto: ["c/4", "e/4"],
  tenor: ["a/3", "c/4"],
  percussion: ["b/4", "d/5"],
};

function addMark(note: StaveNote, id: string) {
  const art = articulations.get(id);
  const ornament = ornaments.get(id);
  if (art) note.addModifier(new Articulation(art).setPosition(Modifier.Position.ABOVE), 0);
  else if (ornament) note.addModifier(new Ornament(ornament), 0);
  else if (id === "tremolo") note.addModifier(new Tremolo(3), 0);
  else if (id === "arpeggio") note.addModifier(new Stroke(Stroke.Type.ARPEGGIO_DIRECTIONLESS), 0);
  else if (id === "appoggiatura" || id === "acciaccatura") {
    const grace = new GraceNote({ keys: [note.keys[0]!], duration: "8", slash: id === "acciaccatura" });
    note.addModifier(new GraceNoteGroup([grace], true), 0);
  } else return false;
  return true;
}

function makeItem(
  event: MusicEvent,
  voiceId: string,
  clef: string,
  key: string,
  offset: number,
  stemDirection: number,
  state: Map<string, string>,
  centered: boolean,
  instrument?: Instrument,
  positions?:Map<string,LabelPosition>,
): Item {
  const duration = event.ratio
    ? writtenDuration([1, event.ratio.unit])
    : writtenDuration(event.duration, event.tuplet ? 3 : undefined);
  const pitches =
    event.kind === "note"
      ? [event.midi, ...(event.extra ?? [])].map((midi, i) =>
          spellPitch(midi + offset, key, i ? undefined : event.accidental),
        )
      : [];
  if (event.kind === "note" && event.hit && instrument?.kit) {
    const hit = instrument.kit.find(h=>h.id===event.hit);
    if (hit) {
      const line = hit.line-1 + Math.floor((5-(instrument.lines ?? 5))/2);
      const step = 30+line*2;
      pitches[0] = { key: "cdefgab"[step%7]!+"/"+Math.floor(step/7), sign:"" };
    }
  }
  const head = event.kind === "note" && event.head ? "/" + event.head : "";
  if (event.kind === "note" && event.stem) stemDirection = event.stem === "up" ? 1 : -1;
  const note = new StaveNote({
    keys: pitches.length
      ? pitches.map((p) => p.key + head)
      : [restKeys[clef]![centered || duration.value === "1" ? 1 : 0]],
    clef,
    duration: centered ? "1" : duration.value,
    type: pitches.length ? "n" : "r",
    dots: centered ? 0 : duration.dots,
    alignCenter: centered,
    ...(event.tuplet ? {} : { durationOverride: new VFDuration(...event.duration) }),
    ...(stemDirection ? { stemDirection } : { autoStem: true }),
  });
  pitches.forEach(({ key, sign }, index) => {
    const position = key[0]! + key.slice(key.indexOf("/"));
    const actual = key.slice(1, key.indexOf("/")) || "n";
    const previous = state.get(position);
    const forced = index === 0 && event.kind === "note" && event.accidental;
    const symbol = !previous || forced ? sign : previous === actual ? "" : actual;
    if (symbol) note.addModifier(new Accidental(symbol), index);
    state.set(position, actual);
  });
  if (!centered) for (let i = 0; i < duration.dots; i++) Dot.buildAndAttach([note], { all: true });
  if (event.kind === "note" && event.grace?.length) {
    const graces = event.grace.map(midi => new GraceNote({
      keys: [spellPitch(midi+offset,key).key], duration: "8", slash:true,
    }));
    note.addModifier(new GraceNoteGroup(graces, true), 0);
  }
  const labels = (event.marks ?? []).filter(
    (id) => id !== "volta1" && id !== "volta2" && !spans.has(id) &&
      (positions?.has(event.id+"/mark:"+id) || !addMark(note, id)),
  );
  return { note, event, voiceId, labels };
}

function addSpans(context: RenderContext, line: Item[]) {
  line.forEach((item, index) => {
    const firstNote = item.note;
    const lastNote = line[index + 1]?.note;
    for (const id of item.event.marks ?? []) {
      if (!spans.has(id)) continue;
      if (id === "tie") {
        const firstIndexes: number[] = [],
          lastIndexes: number[] = [];
        firstNote.keys.forEach((key, i) => {
          const j = lastNote
            ? lastNote.keys.findIndex(
                (other) => other.split("/").slice(0, 2).join("/") === key.split("/").slice(0, 2).join("/"),
              )
            : i;
          if (j !== -1) {
            firstIndexes.push(i);
            lastIndexes.push(j);
          }
        });
        if (!firstIndexes.length) {
          firstIndexes.push(0);
          lastIndexes.push(0);
        }
        new StaveTie({ firstNote, lastNote: lastNote ?? null, firstIndexes, lastIndexes })
          .setContext(context)
          .draw();
      } else if (id === "slur")
        new Curve(firstNote, lastNote, { openingDirection: "up" }).setContext(context).draw();
      else if (!lastNote) item.labels.push(id);
      else if (id === "glissando") {
        new StaveLine({ firstNote, lastNote, firstIndexes: [0], lastIndexes: [0] })
          .setContext(context)
          .draw();
      } else {
        const kind = id === "crescendo" ? StaveHairpin.type.CRESC : StaveHairpin.type.DECRESC;
        new StaveHairpin({ firstNote, lastNote }, kind)
          .setPosition(Modifier.Position.BELOW)
          .setContext(context)
          .draw();
      }
    }
  });
}

function shape<T extends keyof SVGElementTagNameMap>(tag: T, attrs: Record<string, string | number>) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  node.setAttribute("stroke", "none");
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}

type Band={left:number;right:number;top:number;bottom:number};

/** Reserva a caixa da indicação. Um deslocamento manual é intencional e não se sobrescreve. */
function lane(placed:Band[],x:number,initial:number,width:number,low:boolean,music:boolean,fixed:boolean) {
  const left=x-width/2,right=x+width/2;
  const up=music?18:14, down=music?6:4;
  let y=initial;
  if(!fixed) {
    for(let pass=0;pass<placed.length;pass++) {
      const hit=placed.find(b=>left<b.right+2 && right>b.left-2 && y-up<b.bottom+1 && y+down>b.top-1);
      if(!hit) break;
      y=low ? hit.bottom+up+1 : hit.top-down-1;
    }
  }
  placed.push({left,right,top:y-up,bottom:y+down});
  return y;
}

function annotate(svg:SVGSVGElement,item:Item,x:number,area:Area,offset:number,placed:Band[],positions?:Map<string,LabelPosition>) {
  const { event, labels } = item;
  const { bottom, gap } = area;
  let above = Math.min(bottom - 4 * gap - 15, ...item.note.getYs().map((y) => y - 14));
  let below = Math.max(bottom + 21, ...item.note.getYs().map((y) => y + 22));
  if (!item.note.isRest() && item.note.hasStem()) {
    const stem = item.note.getStemExtents();
    above = Math.min(above, stem.topY - 12);
    below = Math.max(below, stem.topY + 19);
  }
  const label = (feature:string,value:string,low:boolean,music=false,strong=false) => {
    const rule=positions?.get(event.id+"/"+feature);
    if (!value || rule?.visible===false) return;
    if (rule && rule.side!=="auto") low=rule.side==="below";
    const px=x+(rule?.dx??0)*gap;
    let py=(low?below:above)+(rule?.dy??0)*gap;
    const text = shape("text", {
      "data-annotation":feature,
      "data-owner":event.id,
      ...(rule?{"data-position":"custom"}:{}),
      x:px, y:py,
      "text-anchor": "middle",
      "font-family": music ? "Bravura" : "Inter, sans-serif",
      "font-size": music ? 30 : 14,
      "font-weight": strong ? 600 : 400,
      fill: "#171b1a",
      "pointer-events": "none",
    });
    text.textContent = value;
    svg.append(text);
    const length = text.getComputedTextLength();
    const room = Math.max(36, Math.min(area.end - area.start, 2 * Math.min(x - area.left, area.right - x)));
    if (length > room) {
      text.setAttribute("data-stretch",String(room/length));
      text.setAttribute("textLength", String(room));
      text.setAttribute("lengthAdjust", "spacingAndGlyphs");
    }
    py=lane(placed,px,py,Math.min(length,room),low,music,Boolean(rule));
    text.setAttribute("y",String(py));
    if (low) below=Math.max(below,py)+(music?24:17);
    else above=Math.min(above,py)-(music?24:17);
  };
  if (event.kind === "note") {
    if (event.chord) label("chord",transposeChord(event.chord,offset), false, false, true);
    if (event.diagram) above = diagramOnStaff(svg, event.diagram, event.id, x, above, area.left, area.right);
  }
  if (event.text) label("text",event.text,false);
  for (const id of labels) {
    const command = byId.get(id);
    if (!command) continue;
    const glyph = command.glyph || command.label;
    const music = /^[\uE000-\uF8FF]/.test(glyph);
    const low = /^(p{1,4}|f{1,4}|mp|mf|sfz|fp|pedal|pedalUp|softPedal|treCorde|ottavaBassa)$/.test(id);
    label("mark:"+id,glyph,low,music);
  }
  return { top: above - 5, bottom: below + 5 };
}

function splitRest(event: MusicEvent): MusicEvent[] {
  if (event.kind !== "rest" || event.tuplet) return [event];
  let start = event.start;
  return restDurations(start, event.duration).map((duration, i) => {
    const rest = { ...event, start, duration };
    if (i) {
      delete rest.text;
      delete rest.marks;
    }
    start = sum([start, duration]);
    return rest;
  });
}

function drawMeasure(
  context: RenderContext,
  stave: Stave,
  area: Area,
  active: number,
  offset: number,
  lines: Map<number, Item[]>,
  instrument?: Instrument,
  positions?:Map<string,LabelPosition>,
) {
  const { measure, clef, key } = area;
  const occupied = measure.voices.map(
    (v) => v.events.length > 1 || v.events.some((e) => e.kind === "note" || e.marks?.length || e.text),
  );
  const anySound = occupied.some(Boolean);
  const multiple = occupied.filter(Boolean).length > 1;
  const voices: Voice[] = [];
  const beams: Beam[] = [];
  const tuplets: Tuplet[] = [];
  const items: Item[] = [];
  measure.voices.forEach((voice, index) => {
    if (!occupied[index] && (anySound || index !== Math.min(active, measure.voices.length - 1))) return;
    const state = new Map<string, string>();
    const centered = voice.events.length === 1 && voice.events[0]?.kind === "rest" && !measure.pickup;
    const events = centered ? voice.events : voice.events.flatMap(splitRest);
    const notes = events.map((event) => {
      const item = makeItem(
        event,
        voice.id,
        clef,
        key,
        offset,
        multiple ? (index % 2 ? -1 : 1) : 0,
        state,
        centered,
        instrument,positions,
      );
      items.push(item);
      const line = lines.get(index) ?? [];
      line.push(item);
      lines.set(index, line);
      return item.note;
    });
    const groups = new Map<string, { members: StaveNote[]; actual: number; normal: number }>();
    events.forEach((event, i) => {
      if (!event.tuplet) return;
      const group = groups.get(event.tuplet) ?? {
        members: [], actual: event.ratio?.actual ?? 3, normal: event.ratio?.normal ?? 2,
      };
      group.members.push(notes[i]!);
      groups.set(event.tuplet, group);
    });
    const runs = beamRuns(measure, events);
    for (const run of runs) {
      const members = run.map(i => notes[i]!);
      // Uma duração importada pode não possuir grafia binária exata.
      if (members.some(note => Number(note.getDuration()) < 8)) continue;
      const forced = run.map(i => events[i]!).find(e => e.kind === "note" && e.stem);
      if (forced?.kind === "note" && forced.stem)
        for (const note of members) note.setStemDirection(forced.stem === "up" ? 1 : -1);
      beams.push(new Beam(members, !multiple && !forced));
    }
    for (const { members, actual, normal } of groups.values()) {
      if (members.length === actual) tuplets.push(new Tuplet(members, {
        numNotes: actual, notesOccupied: normal, ratioed: normal !== 2,
      }));
    }
    const meter = measure.meter.join("/");
    const vfVoice = new Voice(meter).setMode(Voice.Mode.SOFT).addTickables(notes);
    voices.push(vfVoice);
  });
  const formatter = new Formatter();
  formatter.joinVoices(voices).formatToStave(voices, stave);
  for (const voice of voices) voice.draw(context, stave);
  for (const element of [...beams, ...tuplets]) element.setContext(context).draw();

  for (const { note, event } of items) {
    if (event.kind === "rest" && event.hidden) {
      const group = note.getSVGElement();
      if (group) group.style.opacity = "0";
    }
  }
  return items;
}

// Consultar a geometria em sequência, sem invalidar o layout com a escrita
// do próximo compasso. Conservar a ordem musical antes de priorizar rótulos.
function measureHeads(annotations: { area: Area; item: Item }[]) {
  for (const { area, item: { note, event, voiceId } } of annotations) {
    if (event.kind === "rest" && event.hidden && isSpacer(event)) continue;
    note.noteHeads.forEach((head, i) => {
      const element = head.getSVGElement();
      if (!(element instanceof SVGGraphicsElement)) return;
      // O grupo do VexFlow inclui o acidente à esquerda. Seleção, cifra e
      // TAB compartilham a posição do glifo musical, sem os modificadores.
      const glyph = element.querySelector<SVGTextElement>(":scope > text");
      const box = (glyph ?? element).getBBox();
      area.heads.push({
        event,
        voiceId,
        element,
        x: box.x + box.width / 2,
        midi: event.kind === "note" ? (i ? event.extra?.[i - 1] : event.midi) : undefined,
        y: note.getYs()[i] ?? area.bottom - 2 * area.gap,
      });
    });
  }
}

function measurePlan(measures: Measure[]) {
  let clef = "treble";
  let key = "C";
  return measures.map((measure, index) => {
    const previous = measures[index - 1];
    const newClef = safeClef(measure.clef ?? clef);
    const newKey = safeKey(measure.key ?? key);
    const showClef = !previous || clef !== newClef;
    const showKey = !previous || key !== newKey;
    const showMeter = !previous || previous.meter.join("/") !== measure.meter.join("/");
    const symbols = Math.abs(fifths(newKey)) + Math.abs(fifths(key));
    const margin =
      (showClef ? 38 : 0) +
      (showMeter ? 27 : 0) +
      (showKey && symbols ? 8 + 12 * symbols : 0) +
      (measure.bar?.startsWith("repeat") ? 20 : 0);
    const weight = Math.max(4, ...measure.voices.map((v) => v.events.length));
    const prevKey = key;
    clef = newClef;
    key = newKey;
    return { measure, clef, key, prevKey, showClef, showKey, showMeter, margin, weight };
  });
}

export type RowMetric = {margin:number;weight:number};
export function rowMetrics(staves: Measure[][]): RowMetric[] {
  const plans = staves.map(measurePlan);
  return plans[0]?.map((_,i) => ({
    margin: Math.max(...plans.map(p=>p[i]!.margin)),
    weight: Math.max(...plans.map(p=>p[i]!.weight)),
  })) ?? [];
}

function tablature(svg: SVGSVGElement, areas: Area[], instrument: Instrument, y: number) {
  const group = shape("g", {class:"linked-tab","pointer-events":"none"});
  const strings = instrument.strings!.length;
  const gap = 13;
  for (const area of areas) {
    for (let i=0;i<strings;i++) group.append(shape("line",{
      x1:area.left, x2:area.right, y1:y+i*gap, y2:y+i*gap, stroke:"#222", "stroke-width":0.8,
    }));
    for (const x of [area.left,area.right]) group.append(shape("line",{
      x1:x,x2:x,y1:y,y2:y+(strings-1)*gap,stroke:"#222",
    }));
    const tabs = tabForHeads(instrument, area.heads);
    for (const [index, head] of area.heads.entries()) {
      const e = head.event;
      if (e.kind !== "note" || head.midi === undefined) continue;
      const pos = tabs[index];
      const text = shape("text",{
        x:head.x,y:y+((pos?.string??1)-1)*gap+4, "text-anchor":"middle",
        "font-size":12,"font-family":"Inter, sans-serif","font-weight":600,
        fill:pos?"#121717":"#912019",stroke:"white","stroke-width":3,"paint-order":"stroke",
        "data-tab-event":e.id,
      });
      text.textContent = pos ? String(pos.fret) : "?";
      group.append(text);
    }
  }
  svg.append(group);
  return y+(strings-1)*gap+12;
}

function drawMultiRest(svg:SVGSVGElement,area:Area,count:number) {
  const center=(area.start+area.end)/2;
  const half=Math.max(8,Math.min((area.end-area.start)*0.32,100));
  const y=area.bottom-area.gap*2;
  const group=shape("g",{"data-rest-count":count, role:"img","aria-label":count+" compassos de pausa"});
  const line=(x1:number,y1:number,x2:number,y2:number,w:number)=>
    group.append(shape("line",{x1,y1,x2,y2,stroke:"#121717","stroke-width":w}));
  line(center-half,y,center+half,y,5);
  for (const x of [center-half,center+half]) line(x,y-area.gap,x,y+area.gap,1.6);
  const number=shape("text",{x:center,y:y-area.gap*3.1,"font-family":"Inter, sans-serif",
    "font-size":20,"font-weight":600,"text-anchor":"middle",fill:"#121717"});
  number.textContent=String(count);
  group.append(number);
  svg.append(group);
}

export function drawRow(
  host: HTMLDivElement,
  measures: Measure[],
  voice: number,
  offset: number,
  printing = false,
  metrics?: RowMetric[],
  instrument?: Instrument,
  staffSize = 7,
  showTab = true,
  headers?: BarLabel[],
  restCounts?:number[],
  positions?:LabelPosition[],
  guides?:GuideWord[][],
  extensions?:Extension[],
) {
  const exceptions=positions?.length?new Map(positions.map(e=>[positionKey(e),e])):undefined;
  const plan = measurePlan(measures).map((bar,i)=>({...bar,...metrics?.[i]}));
  const totalWeight = plan.reduce((sum, m) => sum + m.weight, 0);
  const margins = plan.reduce((sum, m) => sum + m.margin, 0);
  // Keep the same musical grid at 60–200%. Only the SVG display size should scale.
  const zoom = window.matchMedia("print").matches
    ? 1
    : Number(getComputedStyle(host).getPropertyValue("--zoom")) || 1;
  // As quatro distâncias da pauta somam 40 unidades SVG. Usar a largura
  // livre depois de margens, nomes e parênteses também em Carta e paisagem.
  // clientWidth permanece em pixels CSS quando a prova é reduzida na tela.
  const requested=printing ? host.clientWidth*25.4/96*40/staffSize :
    Math.round(host.clientWidth / zoom * 7 / staffSize);
  const width = Math.max(
    requested,
    32 * totalWeight + margins + 6,
    240,
  );
  const rowHeight = 136;
  host.replaceChildren();
  const renderer = new Renderer(host, Renderer.Backends.SVG);
  renderer.resize(width, rowHeight);
  // Renderer.resize also fixes the container size, which would prevent reflow on mobile.
  host.style.width = "100%";
  host.style.height = "auto";
  const svg = host.querySelector("svg")!;
  const context = renderer.getContext();
  const areas: Area[] = [];
  const lines = new Map<number, Item[]>();
  const annotations: { area: Area; item: Item }[] = [];
  let x = 3;
  for (const part of plan) {
    const { measure, clef, key, prevKey, showClef, showKey, showMeter, margin, weight } = part;
    const w = margin + ((width - margins - 6) * weight) / totalWeight;
    const stave = new Stave(x, 8, w, { clef, leftBar: x === 3 });
    if (instrument?.percussion && instrument.lines && instrument.lines < 5) {
      const firstLine = Math.floor((5-instrument.lines)/2);
      stave.setConfigForLines(Array.from({length:5},(_,i)=>({visible:i>=firstLine && i<firstLine+instrument.lines!})));
    }
    if (showClef) stave.addClef(clef);
    if (showKey && (key !== "C" || prevKey !== "C")) stave.addKeySignature(key, prevKey);
    if (showMeter) stave.addTimeSignature(measure.meter.join("/"));
    if (measure.bar === "repeatStart") stave.setBegBarType(BarlineType.REPEAT_BEGIN);
    stave.setEndBarType(barTypes[measure.bar ?? "single"]);
    if (measure.rehearsal) stave.setSection(measure.rehearsal, 0);
    const endings = measure.voices.flatMap((v) => v.events.flatMap((e) => e.marks ?? []));
    const volta = ["volta1", "volta2"].filter((id) => endings.includes(id)).map((id) => id.slice(-1) + ".");
    if (volta.length && (!headers || (headers.length && !headers[areas.length]?.ending)))
      stave.setVoltaType(VoltaType.BEGIN_END, volta.join(", "), 22);
    stave.setContext(context).draw();
    if (metrics?.length && margin > 0) stave.setNoteStartX(Math.max(stave.getNoteStartX(),x + margin + 7));
    const area = {
      measure,
      clef,
      key,
      left: x,
      right: x + w,
      start: stave.getNoteStartX(),
      end: stave.getNoteEndX(),
      bottom: stave.getYForLine(4),
      gap: stave.getSpacingBetweenLines(),
      heads: [],
    };
    areas.push(area);
    const rests=restCounts?.[areas.length-1] ?? 1;
    if (printing && rests>1) {
      drawMultiRest(svg,area,rests);
    } else {
      for (const item of drawMeasure(context, stave, area, voice, offset, lines, instrument, exceptions))
        annotations.push({ area, item });
    }
    x += w;
  }

  measureHeads(annotations);
  for (const line of lines.values()) addSpans(context, line);
  // Bravura's font metrics include large invisible ascenders and descenders.
  // Use the actual positions of heads, stems and labels for vertical spacing.
  let top = 0;
  let bottom = rowHeight;
  const placed:Band[]=[];
  // Priorizar a voz que foi posicionada explicitamente. Evita empurrar a
  // indicação manual quando outra voz divide o mesmo tempo.
  if(exceptions?.size) {
    const owners=new Set([...exceptions.values()].map(rule=>rule.eventId));
    annotations.sort((a,b)=>Number(owners.has(b.item.event.id))-Number(owners.has(a.item.event.id)));
  }
  for (const { area, item } of annotations) {
    const head = area.heads.find((h) => h.event === item.event);
    if (!head) continue;
    const bounds = annotate(svg, item, head.x, area, offset, placed, exceptions);
    top = Math.min(top, bounds.top);
    bottom = Math.max(bottom, bounds.bottom);
  }
  const anchors = [];
  for (const area of areas) {
    const seen = new Set<string>();
    for (const head of area.heads) {
      const event = head.event;
      if (event.kind !== "note" || (!event.lyrics?.length && !event.lyric) || seen.has(event.id)) continue;
      seen.add(event.id);
      anchors.push({event, voice:area.measure.voices.findIndex(v=>v.id===head.voiceId), x:head.x});
    }
  }
  const support=(guides??[]).flatMap((words,i)=>{
    const area=areas[i]!;
    const [n,d]=area.measure.pickup??area.measure.meter;
    return words.map(word=>{
      const matching=area.heads.find(h=>compare(h.event.start,word.start)===0);
      const ratio=word.start[0]*d/(word.start[1]*n);
      return {...word,x:matching?.x??area.start+(area.end-area.start)*ratio};
    });
  });
  if (anchors.length||support.length)
    bottom = versesOnStaff(svg, anchors, areas[0]!.start, width-3, bottom, support, extensions);
  top = barLabels(svg, headers, areas.map(a=>a.left), top, width-3);
  if (showTab && instrument?.strings?.length) bottom = tablature(svg,areas,instrument,bottom + 6);
  svg.setAttribute("viewBox", `0 ${top} ${width} ${bottom - top}`);
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(bottom - top));
  svg.style.cssText = "display:block;width:100%;height:auto;overflow:visible";
  const targets = shape("g", { class: "staff-measures" });
  svg.prepend(targets);
  for (const area of areas) {
    const rect = shape("rect", {
      "data-measure-id": area.measure.id,
      x: area.start,
      y: area.bottom - 50,
      width: Math.max(1, area.end - area.start),
      height: 60,
      fill: "transparent",
      "pointer-events": "all",
    });
    targets.append(rect);
    for (const head of area.heads) {
      svg.append(
        shape("rect", {
          "data-event-id": head.event.id,
          x: head.x - 9,
          y: head.y - 10,
          width: 18,
          height: 20,
          fill: "transparent",
          "pointer-events": "all",
        }),
      );
    }
  }
  return { svg, areas };
}

// Cada desenho ganha um SVG próprio. A chave fraca permite descartá-lo
// ao trocar de página, tamanho ou revisão, mesmo durante o ensaio.
const painted = new WeakMap<SVGSVGElement,{key:string;layer:Element}>();

export function highlight(
  row: ReturnType<typeof drawRow>,
  selected: string[],
  cursor: { voiceId: string; start: Fraction } | null,
) {
  const { svg, areas } = row;
  const active = new Set(selected);
  const local:string[]=[];
  let voiceHere=false;
  for(const area of areas) {
    if(cursor && area.measure.voices.some(voice=>voice.id===cursor.voiceId)) voiceHere=true;
    if(active.size) for(const head of area.heads) {
      if(active.has(head.event.id)) local.push(head.event.id);
    }
  }
  // Ao atravessar uma pauta sem seleção, apague a marca anterior uma vez.
  // A posição em outra pauta e a seleção de outras notas não afetam este SVG.
  const key=JSON.stringify([voiceHere ? [cursor!.voiceId,cursor!.start] : null,local]);
  const old=painted.get(svg);
  if(old?.key===key && old.layer.parentNode===svg) return;
  old?.layer.remove();
  const layer = shape("g", { class: "staff-selection", "pointer-events": "none" });
  svg.prepend(layer);
  painted.set(svg,{key,layer});
  for (const area of areas) {
    for (const head of area.heads) {
      const marked = active.has(head.event.id);
      head.element.style.fill = marked ? "#00695e" : "";
      if (!marked) continue;
      layer.append(
        shape("rect", {
          x: head.x - 11,
          y: Math.min(area.bottom - 47, head.y - 10),
          width: 22,
          height: Math.max(area.bottom + 7, head.y + 10) - Math.min(area.bottom - 47, head.y - 10),
          fill: "#d4f5e9",
          rx: 4,
        }),
      );
    }
    const selectedVoice = area.measure.voices.find((v) => v.id === cursor?.voiceId);
    if (cursor && selectedVoice && !selectedVoice.events.some(e=>isSpacer(e) && compare(e.start,cursor.start)===0)) {
      const onset = area.heads.find(
        (h) =>
          h.voiceId === selectedVoice.id &&
          h.event.kind === "note" &&
          compare(h.event.start, cursor.start) === 0,
      );
      const meter = area.measure.pickup ?? area.measure.meter;
      const progress = (cursor.start[0] * meter[1]) / (cursor.start[1] * meter[0]);
      const x = onset ? onset.x + 10 : area.start + (area.end - area.start) * progress;
      layer.append(
        shape("line", {
          x1: x,
          x2: x,
          y1: area.bottom - 52,
          y2: area.bottom + 12,
          stroke: "#007564",
          "stroke-width": 2,
        }),
      );
    }
  }
}
