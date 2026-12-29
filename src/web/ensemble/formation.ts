import type { Project } from "../../core/archive";
import { type Measure, type MusicEvent, type Part, partFor } from "../../core/model";
import { checkRange, type Instrument, validateProfile } from "../../core/instruments/profile";
import { chordTabs, retuneAll, type RetuneMode, TabConflict, type TabPosition, validateTab } from "../../core/instruments/tab";
import { transposeHarmony } from "../../core/harmony";
import { exercises } from "../../core/exercises";
import { keyFor } from "../../layout/part";
import { blankStaff, instrumentFor, uid } from "../music";
import { checkTuningLinks, tuningLocation } from "./tuning-links";

export function partNotes(part: Part) {
  return [part,...(part.staves??[])].flatMap(s=>s.measures.flatMap(m=>m.voices.flatMap(v=>
    v.events.filter(e=>e.kind==="note"))));
}

type Note = Extract<MusicEvent, { kind: "note" }>;
export type KeepPitch = "written" | "concert";
export type InstrumentChange = {
  semitones:number; pitches:number; warning:number; outside:number; keys:number;
  chords:number; reviews:number; tabs:number; missingTabs:number; removedTabs:number;
  linkedPlayers:number; ties:number; requiresConfirmation:boolean;
  sample?:{before:number;after:number;writtenBefore:number;writtenAfter:number};
  sampleChord?:{before:string;after:string};
  firstRange?:{measure:number;pitch:number};
  firstMissing?:{measure:number;pitch:number};
};

function canDiscard(part: Part) {
  return (part.staves ?? []).every(s=>s.measures.every(m=>!m.rehearsal &&
    m.voices.every(v=>!v.name && !v.lyricLanguages?.some(Boolean) && v.events.every(e=>
      e.kind==="rest" && !e.marks?.length && !e.text && !e.tuplet && !e.hidden))));
}

/** O planejamento não toca na grade. Só aplicar depois de conferir a última
 * altura, inclusive nos acordes, apojaturas e pautas auxiliares. */
function planChange(p: Project, id: string, next: Instrument, keep:KeepPitch) {
  const part=partFor(p.score,id);
  const current=instrumentFor(p,id);
  const item=p.instruments.find(i=>i.id===next.id) ?? validateProfile(next);
  const semitones=keep==="written" ? current.writtenOffset-item.writtenOffset : 0;
  const players=new Set(part.measures.flatMap(m=>m.players?.map(span=>span.playerId)??[]));
  const report:InstrumentChange={
    semitones,pitches:0,warning:0,outside:0,keys:0,chords:0,reviews:0,tabs:0,missingTabs:0,
    removedTabs:0,linkedPlayers:players.size,ties:0,requiresConfirmation:false,
  };
  if (current.id===item.id) return {report,apply:()=>part};
  if (!item.grand && part.staves?.length && !canDiscard(part))
    throw new Error("A segunda pauta tem conteúdo. Transfira as notas antes de trocar o instrumento.");
  const starts=new Set(exercises(p).map(block=>block.first));
  const keys:{bar:Measure;key:string}[]=[];
  const notes:{original:Note;updated:Note}[]=[];

  function pitch(midi:number,measure:number) {
    const n=midi+semitones;
    if (n<0 || n>127) throw new Error("A nova escrita excede a extensão MIDI no compasso "+measure+".");
    report.pitches++;
    const range=checkRange(item,n);
    if (range!=="inside") {
      report[range]++;
      report.firstRange??={measure,pitch:n};
    }
    return n;
  }
  function changeNote(note:Note,measure:number) {
    if (note.crossStaff && !item.grand)
      throw new Error("Devolva a nota à pauta original antes de retirar a segunda pauta.");
    if (note.hit) {
      const hit=item.kit?.find(candidate=>candidate.id===note.hit);
      if (!hit || hit.midi!==note.midi+semitones || hit.head!==(note.head??"normal"))
        throw new Error("O golpe do compasso "+measure+" não tem vínculo compatível no novo mapa.");
    }
    if (note.marks?.some(mark=>mark==="tie" || mark==="slur")) report.ties++;
    const updated:Note={...note,midi:pitch(note.midi,measure)};
    if (note.extra) updated.extra=note.extra.map(n=>pitch(n,measure));
    if (note.grace) updated.grace=note.grace.map(n=>pitch(n,measure));
    report.sample??={before:note.midi,after:updated.midi,writtenBefore:note.midi+current.writtenOffset,
      writtenAfter:updated.midi+item.writtenOffset};
    if (note.chord) {
      if (semitones) transposeHarmony(updated,semitones);
      if (updated.chord!==note.chord) {
        report.chords++;
        report.sampleChord??={before:note.chord,after:updated.chord!};
      }
      if (updated.chordReview || updated.diagram) report.reviews++;
    }
    if (item.strings) {
      const tabs=chordTabs(item,updated);
      for (const [index,tab] of tabs.entries()) {
        if (tab) report.tabs++;
        else {
          report.missingTabs++;
          report.firstMissing??={measure,pitch:index ? updated.extra![index-1]! : updated.midi};
        }
      }
      setPositions(updated,tabs);
      validateTab(item,updated);
    } else if (note.tab || note.extraTabs) {
      report.removedTabs+=Number(!!note.tab)+(note.extraTabs?.filter(Boolean).length??0);
      delete updated.tab;
      delete updated.extraTabs;
    }
    notes.push({original:note,updated});
  }

  for (const staff of [part,...(part.staves??[])]) {
    for (const [index,bar] of staff.measures.entries()) {
      if (semitones && (bar.key || starts.has(index))) {
        const previous=bar.key??"C";
        const key=keyFor(previous,semitones);
        if (previous!==key) keys.push({bar,key});
      }
      for (const voice of bar.voices) for (const event of voice.events)
        if (event.kind==="note") changeNote(event,index+1);
    }
  }
  report.keys=keys.length;
  report.requiresConfirmation=!!((semitones && (report.pitches || report.keys)) || report.warning ||
    report.outside || report.removedTabs || report.missingTabs || report.reviews);
  function apply() {
    for (const {bar,key} of keys) bar.key=key;
    for (const {original,updated} of notes) {
      for (const field of ["tab","extraTabs","chordAnalysis","chordReview"] as const)
        if (!(field in updated)) delete original[field];
      Object.assign(original,updated);
    }
    if (!p.instruments.includes(item)) p.instruments.push(item);
    part.instrumentId=item.id;
    part.measures[0]!.clef=item.clef??"treble";
    if (!item.grand) delete part.staves;
    else if (!part.staves?.length) part.staves=[blankStaff(part.measures,"bass")];
    if (!p.score.parts.some(t=>t.instrumentId===current.id)) p.instruments=p.instruments.filter(i=>i!==current);
    return part;
  }
  return {report,apply};
}

export function previewInstrumentChange(p:Project,id:string,next:Instrument,keep:KeepPitch="concert") {
  return planChange(p,id,next,keep).report;
}

export function replaceInstrument(p:Project,id:string,next:Instrument,keep:KeepPitch="concert",confirmed?:boolean) {
  const {report,apply}=planChange(p,id,next,keep);
  // O comando antigo já expressa a opção de altura. O formulário sempre
  // informa o estado da confirmação. Perda de TAB exige autorização em ambos.
  if ((confirmed===false && report.requiresConfirmation) ||
      (!confirmed && (report.removedTabs || report.missingTabs)))
    throw new Error("Confira a prévia e confirme a troca de instrumento antes de aplicar.");
  return apply();
}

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

type TuningChange = { target:Note; note:Note; measures:Measure[]; index:number; voice:number };

function requirePositions(inst: Instrument, { note, measures, index, voice }: TuningChange) {
  const tabs = chordTabs(inst, note, true);
  const missing = tabs.indexOf(null);
  if (missing >= 0) {
    const pitch = missing === 0 ? note.midi : note.extra![missing - 1]!;
    throw new Error("Digitação impossível no compasso " + tuningLocation(measures,index,voice) + ", altura MIDI " + pitch +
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
  const pending: TuningChange[] = [];
  for (const staff of [part, ...(part.staves ?? [])]) {
    for (const [index, measure] of staff.measures.entries()) {
      for (const [v,voice] of measure.voices.entries()) for (const target of voice.events) {
        if (target.kind !== "note" || (!changed && target.id !== choice?.id)) continue;
        const note = structuredClone(target);
        if (choice?.id === note.id) setPositions(note, choice.tabs);
        validateTab(original, note);
        const change = { target, note, measures:staff.measures, index, voice:v };
        if (mode === "position") requirePositions(original, change);
        pending.push(change);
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
      const { measures, index, voice } = pending.find(entry => entry.note.id === error.noteId)!;
      throw new Error("Digitação impossível no compasso " + tuningLocation(measures,index,voice) + ", corda " + error.string +
        ". Escolha outra corda ou use a posição automática.");
    }
  }
  if (changed && mode === "position") checkTuningLinks(part, pending);
  // Ao manter o som, buscar as posições automáticas já na afinação final.
  if (mode === "pitch") for (const change of pending) requirePositions(item, change);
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
