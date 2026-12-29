import type { Project } from "./archive";
import { staffs, type MusicEvent } from "./model";
import { distance, segments } from "./selection/interval";
import type { Place } from "./selection/region";
import { compare, type Fraction } from "./time";
import { mergeNotes } from "./selection/voice-merge";

/** Como em Região, pauta por ID, índices de compasso e voz desde zero e fim exclusivo. */
export type VoiceRange = { staffId: string; from: Place; to: Place; voices: number[] };
export type VoiceFilter = "all" | "notes" | "rests" | "hidden";
export type VoiceAction = { kind: "filter"; events: VoiceFilter } | { kind: "merge"; target: number };
export type VoicePosition = { voiceId: string; start: Fraction; ids: string[] };
export type VoiceSelection = VoicePosition & { kind: "filter"; notes: number; rests: number; hidden: number };
export type VoiceMerge = VoicePosition & { kind: "merge"; project: Project; moved: number; joined: number };
export type VoiceConflict = { index: number; voice: number; at: Fraction; reason: string };
export type VoiceBlock = { kind: "blocked"; conflicts: VoiceConflict[] };
export type VoicePreview = VoiceSelection | VoiceMerge | VoiceBlock;

const valid = (v: number) => Number.isInteger(v) && v >= 0 && v < 8;

function category(event: MusicEvent) {
  return event.kind === "note" ? "notes" : event.hidden ? "hidden" : "rests";
}

/** A seleção aponta para os IDs originais. Só uma fusão integral e válida
 * oferece um rascunho de revisão para o histórico do editor. */
export function previewVoices(p: Project, range: VoiceRange, action: VoiceAction): VoicePreview {
  const staff = staffs(p.score).find(s => s.id === range.staffId);
  if (!staff) throw new Error("Escolha uma pauta da grade.");
  const voices = [...new Set(range.voices)].sort((a,b) => a - b);
  if (!voices.length || voices.length !== range.voices.length || !voices.every(valid))
    throw new Error("Escolha vozes distintas entre 1 e 8.");
  const required = [...voices];
  if (action.kind === "merge") {
    if (!valid(action.target) || voices.includes(action.target))
      throw new Error("A voz de destino precisa ser diferente das vozes de origem.");
    required.push(action.target);
  }
  const spans = segments(staff, range.from, distance(staff, range.from, range.to));
  for (const { index } of spans) for (const voice of required) {
    if (!staff.measures[index]!.voices[voice])
      throw new Error("Não há voz " + (voice + 1) + " no compasso " + (index + 1) + ". Crie a voz ou ajuste o trecho.");
  }
  if (action.kind === "merge") return mergeNotes(p, staff.id, spans, voices, action.target);

  const counts = { notes: 0, rests: 0, hidden: 0 };
  const ids: string[] = [];
  let first: { voiceId: string; start: Fraction } | undefined;
  for (const { index, start, end } of spans) {
    const bar = staff.measures[index]!;
    const attacks = voices.flatMap(voice => {
      const line = bar.voices[voice]!;
      return line.events.filter(e => compare(e.start, start) >= 0 && compare(e.start, end) < 0 &&
        (action.events === "all" || category(e) === action.events))
        .map(event => ({ event, voiceId: line.id }));
    });
    // A ordenação estável desempata vozes simultâneas pelo número da voz.
    attacks.sort((a,b) => compare(a.event.start, b.event.start));
    for (const { event, voiceId } of attacks) {
      first ??= { voiceId, start: [event.start[0], event.start[1]] as const };
      ids.push(event.id);
      counts[category(event)]++;
    }
  }
  if (!first) throw new Error("Nenhum evento corresponde ao filtro e ao intervalo escolhidos.");
  return { kind: "filter", ...first, ids, ...counts };
}
