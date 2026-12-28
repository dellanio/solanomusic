import { z } from "zod";
import { identifier, type MusicEvent, type Score } from "./model";

const displacement=z.number().min(-8).max(8).multipleOf(0.25);
export const positionRule=z.object({
  eventId:identifier,
  feature:z.string().max(133).regex(/^(text|chord|mark:[A-Za-z0-9_.:-]+)$/),
  side:z.enum(["auto","above","below"]),
  dx:displacement,dy:displacement,visible:z.boolean(),
}).strict();

export type LabelPosition=z.infer<typeof positionRule>;
export type Anchor=Pick<LabelPosition,"eventId"|"feature">;
export const positionKey=({eventId,feature}:Anchor)=>eventId+"/"+feature;

// As linhas atravessam notas. Os símbolos a seguir também precisam de
// geometria própria. Não podem ser convertidos em caracteres avulsos.
const attached=new Set(["slur","tie","crescendo","diminuendo","glissando","volta1","volta2",
  "arpeggio","appoggiatura","acciaccatura","tremolo"]);

export function indicationNames(event:MusicEvent) {
  return [
    ...(event.text?["text"]:[]),
    ...(event.kind==="note" && event.chord?["chord"]:[]),
    ...Array.from(new Set(event.marks)).filter(id=>!attached.has(id)).map(id=>"mark:"+id),
  ];
}

type WithPositions={partId?:string|undefined;positions?:LabelPosition[]|undefined};
type Layout={overrides?:WithPositions[]|undefined};

export function ownersOf(score:Score,wanted:Set<string>) {
  const owners=new Map<string,string>();
  if (!wanted.size) return owners;
  for (const part of score.parts) for (const line of [part,...(part.staves??[])]) {
    for (const m of line.measures) for (const v of m.voices) for (const e of v.events) {
      if (!wanted.has(e.id)) continue;
      for (const feature of indicationNames(e)) owners.set(positionKey({eventId:e.id,feature}),part.id);
    }
  }
  return owners;
}

/** Durante a leitura, rejeitar vínculos desconhecidos. Uma edição controlada
 * pode retirar o evento. Nesse caso descartar apenas os ajustes já sem dono. */
export function checkPositions<T extends Layout>(score:Score,layouts:T,editing=false):T {
  const entries=layouts.overrides;
  if (!entries?.some(o=>o.positions?.length)) return layouts;
  const wanted=new Set(entries.flatMap(o=>o.positions?.map(a=>a.eventId)??[]));
  const owners=ownersOf(score,wanted);
  const overrides=entries.map(o=>{
    if (!o.positions?.length) return o;
    const seen=new Set<string>();
    const positions=o.positions.filter(entry=>{
      const key=positionKey(entry);
      if (seen.has(key)) throw new Error("Posição de indicação repetida.");
      seen.add(key);
      const owner=owners.get(key);
      if (owner && (!o.partId || owner===o.partId)) return true;
      if (!editing) throw new Error("Indicação inexistente nesta parte.");
      return false;
    });
    return {...o,positions};
  });
  return editing?{...layouts,overrides}:layouts;
}
