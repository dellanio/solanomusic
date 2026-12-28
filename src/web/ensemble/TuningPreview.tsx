import type { Instrument } from "../../core/instruments/profile";
import type { TabPosition } from "../../core/instruments/tab";
import type { Part } from "../../core/model";
import { displayPitch, type View } from "../../core/pitch";
import { partNotes } from "./formation";

type Note = ReturnType<typeof partNotes>[number];
type Head = { midi:number; tab:TabPosition | null };

const heads = (note:Note):Head[] => [note.midi,...(note.extra??[])].map((midi,i)=>({
  midi, tab:(i ? note.extraTabs?.[i-1] : note.tab) ?? null,
}));

/** A edição de afinação conserva a ordem dos eventos e das cabeças do acorde. */
export function compareTuning(before:Part, after:Part, selected:string, instrument:Instrument) {
  const original = partNotes(before);
  const next = partNotes(after);
  let sounds = 0, tabs = 0, diagrams = 0;
  let sample = -1;
  for (const [i,note] of original.entries()) {
    const result = next[i]!;
    const prior = heads(note);
    const changed = heads(result);
    let affected = false;
    for (const [j,head] of changed.entries()) {
      const old = prior[j]!;
      if (old.midi !== head.midi) { sounds++; affected = true; }
      if (old.tab?.string !== head.tab?.string || old.tab?.fret !== head.tab?.fret) {
        tabs++;
        affected = true;
      }
    }
    if (note.id === selected || (sample < 0 && affected)) sample = i;
    if (note.diagram && (note.diagram.capo !== (instrument.capo??0) ||
        note.diagram.strings.join(",") !== instrument.strings?.join(","))) diagrams++;
  }
  if (sample < 0 && next.length) sample = 0;
  const a = sample < 0 ? [] : heads(original[sample]!);
  const b = sample < 0 ? [] : heads(next[sample]!);
  const rows = b.map((head,i)=>({ before:a[i]!, after:head }));
  return { instrument, sounds, tabs, diagrams, rows, selected:original[sample]?.id === selected };
}

export type TuningReport = ReturnType<typeof compareTuning> | { issue:string };

function location(before:TabPosition|null, after:TabPosition|null) {
  const name = (tab:TabPosition|null) => tab ? "Corda " + tab.string + " · casa " + tab.fret : "Sem posição";
  if (before?.string !== after?.string) return name(before) + " → " + name(after);
  return name(before) + (before?.fret !== after?.fret ? " → " + after?.fret : "");
}

export function TuningPreview({ report }: { report:TuningReport }) {
  if ("issue" in report) return <p>{report.issue}</p>;
  const { instrument, sounds, tabs, diagrams, rows, selected } = report;
  function pitch(before:number, after:number, view:View) {
    const from = displayPitch(before,instrument,view);
    return before === after ? from : from + " → " + displayPitch(after,instrument,view);
  }
  return <>
    <strong>{instrument.name}</strong>
    <div className="helper">
      {instrument.capo ? "Capotraste na casa " + instrument.capo : "Sem capotraste"}
      <div style={{display:"flex",flexWrap:"wrap",columnGap:16}}>
        <span>Posições alteradas · {tabs}</span>
        <span>Alturas alteradas · {sounds}</span>
      </div>
    </div>
    {diagrams > 0 && <span>Confira {diagrams === 1 ? "o diagrama" : "os " + diagrams + " diagramas"}.
      A afinação e o capotraste originais continuam salvos.</span>}
    {rows.length > 0 && <strong>{selected ? "Na seleção" : "Exemplo na parte"}</strong>}
    {rows.map(({before,after},i)=>{
      const pair = after.tab && instrument.pairs?.[after.tab.string-1];
      return <div key={i}>
        <strong>{location(before.tab,after.tab)}</strong>
        <div className="helper">Som real · {pitch(before.midi,after.midi,"concert")} (MIDI {after.midi})</div>
        {instrument.writtenOffset !== 0 && <div className="helper">Escrita · {pitch(before.midi,after.midi,"written")}</div>}
        {pair != null && <div className="helper">Segunda corda · {displayPitch(after.midi+pair,instrument,"concert")}</div>}
      </div>;
    })}
  </>;
}
