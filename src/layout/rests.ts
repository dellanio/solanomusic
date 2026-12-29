import type { Measure, Staff } from "../core/model";

/** Um espaço gráfico da prova pode corresponder a vários compassos reais. */
export type PrintSlot = { index:number; length:number };

export function containsCue(m:Measure) {
  return Boolean(m.rehearsal || m.bpm || m.tempoTo || m.tempoUnit || m.startNumber!==undefined ||
    m.pickup || m.bar && m.bar!=="single" || m.voices.some(v=>
      v.events.some(e=>e.marks?.length || e.text)));
}

function canCombine(staff:Staff, index:number) {
  const m=staff.measures[index]!;
  const prev=staff.measures[index-1];
  // A clave inicial acompanha a primeira pausa. Mudanças permanecem legíveis.
  if (containsCue(m) || (index && (m.key || m.clef)) || m.groups) return false;
  if (prev && (prev.meter[0]!==m.meter[0] || prev.meter[1]!==m.meter[1])) return false;
  return m.voices.every(v=>{
    const e=v.events[0]!;
    return v.events.length===1 && e.kind==="rest" && !e.hidden && !e.tuplet && !e.ratio;
  });
}

/** A parte só pode omitir compassos que estejam vazios em todas as suas
 * pautas. Indicações compartilhadas da grade podem estar em outra parte. */
export function printSlots(
  displayed:Staff[], all:Staff[], boundary:(index:number)=>boolean,
):PrintSlot[] {
  const count=displayed[0]!.measures.length;
  const slots:PrintSlot[]=[];
  let running:PrintSlot | undefined;
  for (let index=0;index<count;index++) {
    const quiet=displayed.every(s=>canCombine(s,index)) &&
      all.every(s=>!containsCue(s.measures[index]!));
    if (running && quiet && !boundary(index)) {
      running.length++;
      continue;
    }
    const slot={index,length:1};
    slots.push(slot);
    running=quiet?slot:undefined;
  }
  return slots;
}
