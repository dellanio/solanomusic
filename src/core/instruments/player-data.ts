import { z } from "zod";
import type { Measure, MusicEvent, Part, Score, Staff, Voice } from "../model";
import { invalidTies } from "../ties";
import { compare, fraction, subtract, sum, type Fraction } from "../time";

// O esquema é usado por model.ts. Não importar o modelo em tempo de execução.
const id = z.string().regex(/^[A-Za-z0-9_-][A-Za-z0-9_.:-]{0,127}$/);
const number = z.number().int().nonnegative().safe();
const point = z.tuple([number,number.positive()]).readonly();
export const playerSchema = z.object({
  id, name: z.string().trim().min(1).max(80).regex(/^[^\u0000-\u001f\u007f]+$/),
}).strict();
export const playerSpanSchema = z.object({playerId:id, from:point, to:point}).strict();
export type Player = z.infer<typeof playerSchema>;
export type PlayerSpan = z.infer<typeof playerSpanSchema>;

type Note = Extract<MusicEvent,{kind:"note"}>;
export type PlayerEvent = {
  playerId: string; index: number; part: Part; staff: Staff; voice: Voice; note: Note;
};
const zero: Fraction = [0,1];
const capacity = (bar: Measure) => fraction(...(bar.pickup ?? bar.meter));

/** Mantém as faixas locais em ordem. Só une pontas contíguas da mesma pessoa. */
export function setPlayerSpans(bar: Measure, changes: PlayerSpan[]) {
  const spans: PlayerSpan[] = [];
  for (const span of changes.slice().sort((a,b) => compare(a.from,b.from))) {
    const prev = spans.at(-1);
    if (prev && compare(prev.to,span.from)>0) throw new Error("Há vínculos de músico sobrepostos nesta parte.");
    if (prev && prev.playerId===span.playerId && !compare(prev.to,span.from)) prev.to=span.to;
    else spans.push({...span});
  }
  if (spans.length>64) throw new Error("Use até 64 intervalos de músico por compasso.");
  if (spans.length) bar.players=spans;
  else delete bar.players;
}

export function splitPlayerSpans(original: Measure, at: Fraction, first: Measure, second: Measure) {
  if (!original.players) return;
  const left: PlayerSpan[] = [], right: PlayerSpan[] = [];
  const boundary = fraction(...at);
  for (const span of original.players) {
    const startsBefore = compare(span.from,boundary)<0;
    const endsAfter = compare(span.to,boundary)>0;
    if (startsBefore) left.push({...span, to:endsAfter ? boundary : span.to});
    if (endsAfter) right.push({...span, from:startsBefore ? zero : subtract(span.from,boundary),
      to:subtract(span.to,boundary)});
  }
  setPlayerSpans(first,left);
  setPlayerSpans(second,right);
}

export function joinPlayerSpans(a: Measure, b: Measure, result: Measure) {
  if (!b.players) return;
  const shift = capacity(a);
  const right = b.players.map(span => ({
    ...span, from:sum([shift,span.from]), to:sum([shift,span.to]),
  }));
  setPlayerSpans(result,[...(a.players ?? []),...right]);
}

/** O recorte conserva os compassos e só inclui o cadastro das pessoas
 * com vínculo nas partes e nos exercícios que permanecem visíveis. */
export function playersInView(score: Score): Score {
  if (!score.players) return score;
  const ids=new Set<string>();
  for (const part of score.parts) for (const bar of part.measures) {
    for (const span of bar.players ?? []) ids.add(span.playerId);
  }
  const view={...score};
  const linked=score.players.filter(player=>ids.has(player.id));
  if (linked.length) view.players=linked.map(player=>({...player}));
  else delete view.players;
  return view;
}

function owner(bar: Measure | undefined, event: MusicEvent | undefined) {
  if (!bar?.players || event?.kind!=="note") return;
  const end = sum([event.start,event.duration]);
  for (const span of bar.players) {
    if (compare(span.from,end)>=0) break;
    if (compare(span.to,event.start)<=0) continue;
    if (compare(span.from,event.start)>0 || compare(span.to,end)<0)
      throw new Error("O limite do vínculo do músico corta uma nota. Inclua a nota inteira.");
    return span.playerId;
  }
}

function validateSpans(score: Score) {
  const ids = new Set<string>();
  for (const player of score.players ?? []) {
    if (ids.has(player.id)) throw new Error("Identificador de músico repetido.");
    ids.add(player.id);
  }
  let any = false;
  for (const part of score.parts) {
    for (const staff of part.staves ?? []) {
      if (staff.measures.some(bar => bar.players))
        throw new Error("Registre o vínculo somente na pauta principal da parte.");
    }
    for (const [index,bar] of part.measures.entries()) {
      if (!bar.players) continue;
      any = true;
      const end = capacity(bar);
      let cursor = zero;
      for (const span of bar.players) {
        if (!ids.has(span.playerId)) throw new Error("O músico indicado no vínculo não está na obra.");
        if (compare(span.from,cursor)<0 || compare(span.from,span.to)>=0 || compare(span.to,end)>0 ||
          fraction(...span.from)[1]!==span.from[1] || fraction(...span.to)[1]!==span.to[1]) {
          throw new Error("Intervalo de músico inválido, fora de ordem ou sobreposto no compasso " + (index+1) + ".");
        }
        cursor=span.to;
      }
    }
  }
  return any;
}

/** A faixa da parte cobre todas as suas pautas e vozes. As pausas, inclusive
 * as ocultas, não ocupam as mãos. Conflitos são medidos entre partes distintas. */
export function validatePlayers(score: Score, visit?: (entry: PlayerEvent) => void) {
  if (!validateSpans(score)) return;
  const lines = score.parts.map(part => ({part,staves:[part,...(part.staves ?? [])]}));
  const count = score.parts[0]!.measures.length;
  for (let index=0;index<count;index++) {
    const events: PlayerEvent[] = [];
    for (const {part,staves} of lines) {
      const bar=part.measures[index]!;
      const following=part.measures[index+1];
      if (!bar.players && !following?.players) continue;
      for (const staff of staves) {
        for (const [v,voice] of staff.measures[index]!.voices.entries()) {
          for (const [i,note] of voice.events.entries()) {
            const playerId=owner(bar,note);
            if (note.marks?.some(mark => mark==="tie" || mark==="slur")) {
              const same=voice.events[i+1];
              const next=same ?? staff.measures[index+1]?.voices[v]?.events[0];
              const other=owner(same ? bar : following,next);
              if (playerId!==other || (playerId && (!next || invalidTies([note,next]).length)))
                throw new Error("A troca de músico cortaria uma ligadura no compasso " + (index+1) + ".");
            }
            if (playerId && note.kind==="note") events.push({playerId,index,part,staff,voice,note});
          }
        }
      }
    }
    const busy = new Map<string,{partId:string;end:Fraction}>();
    for (const entry of events.sort((a,b) => compare(a.note.start,b.note.start))) {
      const {playerId,part,note}=entry;
      const last=busy.get(playerId);
      if (last && last.partId!==part.id && compare(note.start,last.end)<0)
        throw new Error("Sobreposição de instrumentos no compasso " + (index+1) + " em " + note.start.join("/") +
          ". Um músico não pode tocar as duas partes ao mesmo tempo. Revise o intervalo ou escolha outro músico.");
      const end=sum([note.start,note.duration]);
      if (!last || compare(last.end,end)<0) busy.set(playerId,{partId:part.id,end});
      visit?.(entry);
    }
  }
}

/** Exige uma associação local para cada músico efetivamente copiado.
 * Igualdade de nomes ou IDs entre obras não autoriza a transferência. */
export function assertPlayerTransfer(target: Score, source: Score, first: number, last: number,
  confirmed?: ReadonlyMap<string,string>) {
  const mapping = new Map<string,string>();
  const existing = new Set(target.players?.map(player=>player.id));
  for (const part of source.parts) {
    for (const bar of part.measures.slice(first,last+1)) {
      for (const {playerId} of bar.players ?? []) {
        const local=confirmed?.get(playerId) ?? (target===source ? playerId : undefined);
        if (!local || !existing.has(local))
          throw new Error("Antes de copiar, confirme como associar cada músico da origem a um músico desta obra.");
        mapping.set(playerId,local);
      }
    }
  }
  return mapping;
}
