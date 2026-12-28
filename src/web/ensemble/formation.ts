import type { Project } from "../../core/archive";
import { type MusicEvent, type Part, partFor } from "../../core/model";
import { type Instrument, validateProfile } from "../../core/instruments/profile";
import { changeCapo, retune, type RetuneMode, positions, validateTab } from "../../core/instruments/tab";
import { blankStaff, instrumentFor, uid } from "../music";

export function partNotes(part: Part) {
  return [part,...(part.staves??[])].flatMap(s=>s.measures.flatMap(m=>m.voices.flatMap(v=>
    v.events.filter(e=>e.kind==="note"))));
}

function canDiscard(part: Part) {
  return (part.staves ?? []).every(s=>s.measures.every(m=>!m.rehearsal &&
    m.voices.every(v=>v.events.every(e=>e.kind==="rest" && !e.marks?.length && !e.text && !e.tuplet && !e.hidden))));
}

export function replaceInstrument(p: Project, id: string, next: Instrument, keep:"written"|"concert") {
  const part = partFor(p.score,id);
  const current = instrumentFor(p,id);
  if (current.id===next.id) return part;
  const item = p.instruments.find(i=>i.id===next.id) ?? validateProfile(next);
  if (!item.grand && part.staves?.length && !canDiscard(part))
    throw new Error("A segunda pauta tem conteúdo. Transfira as notas antes de trocar o instrumento.");
  const notes = partNotes(part);
  if (notes.some(e=>e.hit || e.tab || e.extraTabs))
    throw new Error("Há golpes ou digitações vinculadas. Retire os vínculos antes de trocar o instrumento.");
  const shift = keep==="written" ? current.writtenOffset-item.writtenOffset : 0;
  const shifted = (midi:number) => {
    const n = midi+shift;
    if (n<0 || n>127) throw new Error("A nova escrita excede a extensão MIDI.");
    return n;
  };
  if (shift) for (const note of notes) {
    note.midi=shifted(note.midi);
    if (note.extra) note.extra=note.extra.map(shifted);
    if (note.grace) note.grace=note.grace.map(shifted);
    delete note.accidental;
  }
  if (!p.instruments.includes(item)) p.instruments.push(item);
  part.instrumentId = item.id;
  part.measures[0]!.clef = item.clef ?? "treble";
  if (!item.grand) delete part.staves;
  else if (!part.staves?.length) part.staves=[blankStaff(part.measures,"bass")];
  if (!p.score.parts.some(t=>t.instrumentId===current.id)) p.instruments = p.instruments.filter(i=>i!==current);
  return part;
}

/** Cada alteração de afinação ganha perfil local na obra e mantém irmãos intactos. */
export function tunePart(p: Project, id: string, tuning: number[], capo: number, mode: RetuneMode) {
  const part = partFor(p.score,id);
  const original = instrumentFor(p,id);
  if (!original.strings || tuning.length!==original.strings.length) throw new Error("Confira todas as cordas.");
  const item = structuredClone(original);
  const notes = partNotes(part);
  const proposed = structuredClone(notes);
  for (const note of proposed) {
    fitTab(original,note);
    if (mode==="position" && !note.tab) throw new Error("A nota não tem posição possível na afinação anterior.");
  }
  if (capo<(item.capo??0)) changeCapo(item,proposed,capo,mode);
  tuning.forEach((n,index)=>{
    if (n!==item.strings![index]) retune(item,proposed,index+1,n,mode);
  });
  if (capo!==(item.capo??0)) changeCapo(item,proposed,capo,mode);
  proposed.forEach(note=>validateTab(item,note));
  item.id = uid();
  item.variant = "Afinação pessoal";
  if (p.score.parts.some(t=>t!==part && t.instrumentId===original.id)) p.instruments.push(item);
  else p.instruments[p.instruments.indexOf(original)] = item;
  part.instrumentId = item.id;
  proposed.forEach((note,i)=>Object.assign(notes[i]!,note));
}

type Note = Extract<MusicEvent,{kind:"note"}>;
export function fitTab(inst: Instrument, note: Note) {
  if (!inst.strings) return;
  const taken = new Set<number>();
  const choose = (pitch:number,preferred?:number) => {
    const list = positions(inst,pitch).filter(pos=>!taken.has(pos.string));
    const pos = list.find(pos=>pos.string===preferred) ?? list.sort((a,b)=>a.fret-b.fret)[0];
    if (pos) taken.add(pos.string);
    return pos;
  };
  const tab = choose(note.midi,note.tab?.string);
  if (tab) note.tab=tab;
  else delete note.tab;
  if (note.extra?.length) note.extraTabs = note.extra.map((pitch,i)=>choose(pitch,note.extraTabs?.[i]?.string)??null);
  else delete note.extraTabs;
}

export function movePart(p:Project,id:string,direction:number) {
  const list=p.score.parts;
  const index=list.findIndex(s=>s.id===id);
  const dest=index+direction;
  if (index<0 || !list[dest]) throw new Error("Não é possível mover a parte.");
  const old=list[0]!.measures;
  list.splice(dest,0,...list.splice(index,1));
  const current=list[0]!.measures;
  const translate=(ids:string[])=>ids.map(id=>{
    const i=old.findIndex(m=>m.id===id);
    return current[i]?.id ?? id;
  });
  p.layouts.breaks=translate(p.layouts.breaks);
  const grade=p.layouts.overrides?.find(item=>!item.partId);
  if (grade?.pageBreaks) grade.pageBreaks=translate(grade.pageBreaks);
  if (grade?.systemBreaks) grade.systemBreaks=translate(grade.systemBreaks);
}
