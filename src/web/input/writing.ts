import type { Project } from "../../core/archive";
import { exercises } from "../../core/exercises";
import { chordTabs } from "../../core/instruments/tab";
import { keyFor } from "../../layout/part";
import type { Input, Position } from "../edit";
import { fifths } from "../engrave";
import { toggleChordPitch } from "../ensemble/tablature";
import { instrumentFor, locate, staffOf } from "../music";

type Press = Pick<KeyboardEvent, "key" | "shiftKey" | "ctrlKey" | "metaKey" | "altKey" | "repeat" | "isComposing">;
export type WritingCommand =
  | { kind: "write" }
  | { kind: "select" }
  | { kind: "figure"; input: Input }
  | { kind: "pitch"; letter: string; chord: boolean };

/** Chamado fora dos campos de texto e dos diálogos. A duração é a da
 * ferramenta de entrada. Mudar a figura por tecla não redimensiona a seleção. */
export function writingKey(e: Press, input: Input): WritingCommand | undefined {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.isComposing) return;
  const key = e.key.toLowerCase();
  if (/^[a-g]$/.test(key)) return { kind: "pitch", letter: key, chord: e.shiftKey };
  if (e.shiftKey) return;
  if (key === "n") return { kind: "write" };
  if (key === "escape") return { kind: "select" };
  if (/^[1-7]$/.test(key)) return { kind: "figure", input: { ...input, unit: 2 ** (Number(key) - 1) } };
  if (key === "r") return { kind: "figure", input: { ...input, rest: !input.rest } };
  if (key === ".") return { kind: "figure", input: { ...input, dots: input.dots ? 0 : 1 } };
}

function context(p: Project, pos: Position, letter: string, offset: number) {
  if (!/^[a-g]$/i.test(letter)) throw new Error("Escolha uma letra de A a G.");
  if (!Number.isInteger(offset) || Math.abs(offset) > 48) throw new Error("Transposição inválida.");
  const staff = staffOf(p, pos.voiceId);
  const { m, v, e } = locate(p, pos.voiceId, pos.start);
  const index = staff.measures.indexOf(m);
  // A quebra musical pertence à grade principal e vale para todas as
  // pautas. Quebras de impressão não encerram o contexto da voz.
  const first = exercises(p).find(block => index >= block.first && index < block.end)!.first;
  let key = "C";
  for (let i = index; i >= first; i--) {
    const change = staff.measures[i]!.key;
    if (change) { key = change; break; }
  }
  const name = letter.toLowerCase();
  const natural = [60, 62, 64, 65, 67, 69, 71]["cdefgab".indexOf(name)]!;
  const fifth = fifths(keyFor(key, offset));
  const altered = (fifth > 0 ? "fcgdaeb" : "beadgcf").slice(0, Math.abs(fifth));
  const written = natural + (altered.includes(name) ? Math.sign(fifth) : 0);
  return { staff, first, index, ordinal: m.voices.indexOf(v), v, e, written };
}

/** Altura na vista atual. O painel usa 0..127 e só converte para som real
 * quando o músico confirma a inserção. Empates de oitava preferem subir. */
export function suggestedPitch(p: Project, pos: Position, letter: string, offset: number): number {
  const scope = context(p, pos, letter, offset);
  const { written } = scope;
  const anchor = lastPitch(scope, offset);
  const min = Math.max(0, offset), max = Math.min(127, 127 + offset);
  let pitch = anchor === undefined ? written : written + 12 * Math.round((anchor - written) / 12);
  while (pitch < min) pitch += 12;
  while (pitch > max) pitch -= 12;
  return pitch;
}

function lastPitch({staff,first,index,ordinal,v,e}:ReturnType<typeof context>,offset:number) {
  let anchor: number | undefined;
  for (let i = index; i >= first && anchor === undefined; i--) {
    const line = staff.measures[i]!.voices[ordinal];
    if (!line) continue;
    for (let j = i === index ? v.events.indexOf(e) : line.events.length - 1; j >= 0; j--) {
      const note = line.events[j]!;
      if (note.kind === "note") { anchor = note.midi + offset; break; }
    }
  }
  return anchor;
}

export function previewAnchor(p: Project, pos: Position, offset: number) {
  const scope = context(p, pos, "c", offset);
  return lastPitch(scope, offset) ?? scope.written;
}

/** Shift com uma letra acrescenta a altura acima da nota principal, na
 * primeira oitava do acorde. Uma repetição não deve remover alturas. */
export function addWrittenPitch(p: Project, pos: Position, letter: string, offset: number): Position {
  const { staff, e, written, v } = context(p, pos, letter, offset);
  if (e.kind !== "note") throw new Error("Escolha uma nota para formar o acorde.");
  const instrument = instrumentFor(p, staff.id);
  if (instrument.percussion || instrument.kit || e.hit) throw new Error("Use o mapa para os golpes de percussão.");
  const interval = ((written - (e.midi + offset)) % 12 + 12) % 12;
  const midi = e.midi + interval;
  if (!interval || e.extra?.includes(midi)) throw new Error("Essa altura já faz parte do acorde.");
  if (midi > 127) throw new Error("Altura do acorde fora do intervalo MIDI.");

  const next = structuredClone(e);
  toggleChordPitch(next, midi);
  if (instrument.strings) {
    const tabs = chordTabs(instrument, next, true);
    if (tabs.includes(null)) throw new Error("Falta uma corda livre. Ajuste a digitação da TAB antes de acrescentar a altura.");
    next.tab = tabs[0]!;
    next.extraTabs = tabs.slice(1);
  }
  Object.assign(e, next);
  return { voiceId: v.id, start: e.start, ids: [e.id] };
}
