import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Project } from "../../core/archive";
import { instrumentSchema, type Instrument } from "../../core/instruments/profile";
import { validateTab } from "../../core/instruments/tab";
import { partFor } from "../../core/model";
import type { Position } from "../edit";
import { instrumentFor, locate, uid } from "../music";
import { Tuning, updateTuning } from "./Players";
import { tuningLocation } from "./tuning-links";
import { compareTuning, TuningPreview, type TuningReport } from "./TuningPreview";

type Pair = NonNullable<Instrument["pairs"]>[number];
type Props = { p: Project; id: string; pos: Position };

function decode(value: FormDataEntryValue | null): Pair {
  if (value === "single") return null;
  if (value === "0") return 0;
  if (value === "12") return 12;
  if (value === "-12") return -12;
  throw new Error("Confira a segunda corda de cada ordem.");
}

function readPairs(data: FormData, count: number) {
  let total = 0;
  data.forEach((_, name)=>{ if (name.startsWith("pair-")) total++; });
  if (!total) return undefined;
  if (total !== count) throw new Error("Preencha todas as ordens do instrumento.");
  return Array.from({ length:count }, (_,index)=>decode(data.get("pair-" + (index + 1))));
}

/** A troca da segunda corda e a afinação formam uma única operação. Os limites
 * valem para a combinação final, inclusive nas casas já usadas em acordes. */
export function updateCourses(p: Project, pos: Position, id: string, data: FormData) {
  const part = partFor(p.score, id);
  const original = instrumentFor(p, id);
  if (!original.strings) throw new Error("Este instrumento não tem TAB.");
  const pairs = readPairs(data, original.strings.length);
  if (!pairs || pairs.every((pair,index)=>pair === (original.pairs?.[index] ?? null))) {
    updateTuning(p, pos, id, data);
    return;
  }

  // Isolar a parte e validar primeiro as cordas principais. Um par removido
  // nesta edição não limita a nova altura da sua antiga ordem.
  const working = structuredClone(part);
  const single = { ...original };
  delete single.pairs;
  const local: Project = {
    ...p, score:{ ...p.score, parts:[working] }, instruments:[single],
  };
  updateTuning(local, pos, id, data);
  const item = instrumentFor(local, id);
  const checked = instrumentSchema.safeParse({
    ...item, variant:"Ordens pessoais", ...(pairs.some(pair=>pair !== null) ? { pairs } : {}),
  });
  if (!checked.success) throw new Error("Confira as ordens e o capotraste. As duas cordas devem caber em MIDI 0 a 127.");
  const next = checked.data;
  for (const staff of [working, ...(working.staves ?? [])]) {
    for (const [i, measure] of staff.measures.entries()) {
      for (const [v,voice] of measure.voices.entries()) for (const note of voice.events) {
        if (note.kind !== "note") continue;
        try {
          validateTab(next, note);
        } catch {
          throw new Error("Compasso " + tuningLocation(staff.measures,i,v) +
            ". A segunda corda excede o limite MIDI na posição escolhida.");
        }
      }
    }
  }
  if (next.id === original.id) next.id = uid();
  working.instrumentId = next.id;
  if (p.score.parts.some(other=>other !== part && other.instrumentId === original.id)) p.instruments.push(next);
  else p.instruments[p.instruments.indexOf(original)] = next;
  Object.assign(part, working);
}

export function CourseTuning({ p, id, pos }: Props) {
  const instrument = instrumentFor(p, id);
  const open = instrument.strings ?? [];
  const [pairs, setPairs] = useState<Pair[]>(()=>open.map((_,i)=>instrument.pairs?.[i] ?? null));
  const [strings, setStrings] = useState(()=>open.map(String));
  const [capo, setCapo] = useState(String(instrument.capo ?? 0));

  const [preview, setPreview] = useState<TuningReport | null>(null);
  const result = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if (preview) result.current?.scrollIntoView({block:"center",inline:"nearest"});
  }, [preview]);

  function review(form:HTMLFormElement | null) {
    if (!form || !form.reportValidity()) return;
    // Rodar a mesma operação somente quando solicitada. A parte original,
    // os perfis compartilhados e a revisão não participam da escrita.
    const part = partFor(p.score,id);
    const working = structuredClone(part);
    const local:Project = {
      ...p, score:{ ...p.score, parts:[working] }, instruments:[structuredClone(instrument)],
    };
    try {
      const { e } = locate(local,pos.voiceId,pos.start);
      updateCourses(local,pos,id,new FormData(form));
      setPreview(compareTuning(part,working,e.id,instrumentFor(local,id)));
    } catch (error) {
      setPreview({ issue:error instanceof Error && error.name !== "ZodError"
        ? error.message : "Confira a afinação, as ordens e o capotraste." });
    }
  }

  function update(event: FormEvent<HTMLDivElement>) {
    setPreview(null);
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    const { name, value } = target;
    if (name === "capo") setCapo(value);
    if (name.startsWith("tuning-")) {
      const index = Number(name.slice(7)) - 1;
      setStrings(list=>list.map((pitch,i)=>i === index ? value : pitch));
    }
  }
  return <div style={{display:"contents"}} onInput={update} onChange={()=>setPreview(null)}>
    <Tuning p={p} id={id} pos={pos} draft={strings}/>
    <details data-orders="">
      <summary>Cordas duplas e ordens</summary>
      <p className="helper">Cada ordem ocupa uma linha de TAB. O par compartilha a casa e a nota principal.
        As alturas MIDI abaixo incluem o capotraste. A reprodução e o MIDI usam um ataque por nota.</p>
      {pairs.map((pair,i)=>{
        const main = Number(strings[i]) + Number(capo);
        const other = main + (pair ?? 0);
        const valid = strings[i] && capo && Number.isInteger(main) && main>=0 && main<=127 && other>=0 && other<=127;
        return <label key={i}>Ordem {i+1} · {valid ? pair === null ? main : main + " + " + other : "Confira os limites MIDI"}
          <select name={"pair-"+(i+1)} value={pair ?? "single"} style={{minWidth:0,maxWidth:"100%"}}
            onChange={event=>{
              const value = decode(event.target.value);
              setPairs(current=>current.map((old,j)=>i === j ? value : old));
            }}>
            <option value="single">Corda simples</option>
            <option value="0">Par em uníssono</option>
            <option value="12">Par uma oitava acima</option>
            <option value="-12">Par uma oitava abaixo</option>
          </select>
        </label>;
      })}
      <p className="helper">As mudanças ficam na parte atual. Confira as posições manuais e os diagramas.</p>
    </details>
    <div ref={result} style={{display:"grid",gap:8}}>
      <div className="ensemble-actions">
        <button type="button" className="outline" onClick={e=>review(e.currentTarget.form)}>Conferir afinação</button>
      </div>
      <div aria-live="polite" aria-atomic="true" style={{minWidth:0}}>
        {preview && <section className="channel" role="region" aria-label="Prévia da afinação" style={{overflowWrap:"anywhere"}}>
          <TuningPreview report={preview}/>
        </section>}
      </div>
    </div>
  </div>;
}
