import type { Project } from "../../core/archive";
import { type MusicEvent, type Part, partFor } from "../../core/model";
import { type Instrument, validateProfile } from "../../core/instruments/profile";
import { chordTabs, retuneAll, type RetuneMode, TabConflict, type TabPosition, validateTab } from "../../core/instruments/tab";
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

type Note = Extract<MusicEvent, { kind: "note" }>;
type Choice = { id: string; tabs: (TabPosition | null)[] };

function setPositions(note: Note, [main, ...others]: (TabPosition | null)[]) {
  if (main) note.tab = main;
  else delete note.tab;
  if (others.length) note.extraTabs = others;
  else delete note.extraTabs;
}

export function fitTab(inst: Instrument, note: Note) {
  if (inst.strings) setPositions(note, chordTabs(inst, note));
}

function requirePositions(inst: Instrument, note: Note, bar: number) {
  const tabs = chordTabs(inst, note, true);
  const missing = tabs.indexOf(null);
  if (missing >= 0) {
    const pitch = missing === 0 ? note.midi : note.extra![missing - 1]!;
    throw new Error("Digitação impossível no compasso " + bar + " para a altura MIDI " + pitch +
      ". Confira as cordas disponíveis e o capotraste.");
  }
  setPositions(note, tabs);
  validateTab(inst, note);
}

/** Calcular todas as mudanças antes de substituir o perfil ou uma nota.
 * Só uma mudança de afinação ou de capo cria uma variante local. */
export function tunePart(
  p: Project, id: string, tuning: number[], capo: number, mode: RetuneMode, choice?: Choice,
) {
  const part = partFor(p.score, id);
  const original = instrumentFor(p, id);
  if (!original.strings || tuning.length !== original.strings.length) throw new Error("Confira todas as cordas.");
  const changed = capo !== (original.capo ?? 0) || original.strings.some((pitch, i) => pitch !== tuning[i]);
  const item = structuredClone(original);
  const pending: { target: Note; note: Note; bar: number }[] = [];
  for (const staff of [part, ...(part.staves ?? [])]) {
    for (const [index, measure] of staff.measures.entries()) {
      for (const voice of measure.voices) for (const target of voice.events) {
        if (target.kind !== "note" || (!changed && target.id !== choice?.id)) continue;
        const note = structuredClone(target);
        if (choice?.id === note.id) setPositions(note, choice.tabs);
        validateTab(original, note);
        if (mode === "position") requirePositions(original, note, index + 1);
        pending.push({ target, note, bar: index + 1 });
      }
    }
  }
  if (choice && !pending.some(entry => entry.note.id === choice.id)) {
    throw new Error("A nota não pertence ao instrumento selecionado.");
  }
  if (changed) {
    try {
      retuneAll(item, pending.map(entry => entry.note), tuning, capo, mode);
    } catch (error) {
      if (!(error instanceof TabConflict)) throw error;
      const bar = pending.find(entry => entry.note.id === error.noteId)!.bar;
      throw new Error("Digitação impossível no compasso " + bar + ", corda " + error.string +
        ". Escolha outra corda ou use a posição automática.");
    }
  }
  // Ao manter o som, buscar as posições automáticas já na afinação final.
  if (mode === "pitch") for (const { note, bar } of pending) requirePositions(item, note, bar);
  if (changed) {
    item.id = uid();
    item.variant = "Afinação pessoal";
    if (p.score.parts.some(t => t !== part && t.instrumentId === original.id)) p.instruments.push(item);
    else p.instruments[p.instruments.indexOf(original)] = item;
    part.instrumentId = item.id;
  }
  for (const { target, note } of pending) {
    const changedPitch = target.midi !== note.midi;
    Object.assign(target, note);
    if (changedPitch) delete target.accidental;
  }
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
