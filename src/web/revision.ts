import { parseProject, type Project } from "../core/archive";
import { analyzeChord } from "../core/harmony";
import { validateTab } from "../core/instruments/tab";
import { parseScore, partFor, staffs, type Staff, type Voice } from "../core/model";
import { copyRegion } from "../core/region";
import { invalidTies } from "../core/ties";
import { keyFor } from "../layout/part";
import { put, type Input, type Position } from "./edit";
import { fitTab } from "./ensemble/formation";
import { instrumentFor, locate, staffOf } from "./music";

function ties(staff: Staff, voice: number) {
  return invalidTies(staff.measures.flatMap(m => m.voices[voice]?.events ?? []));
}

function uniqueAdditions(p: Project, before: Voice, after: Voice) {
  const old = new Set(before.events.map(e => e.id));
  const added = new Set(after.events.filter(e => !old.has(e.id)).map(e => e.id));
  if (!added.size) return;
  function check(id: string) {
    if (added.has(id)) throw new Error("Identificador de evento repetido. Tente a inserção outra vez.");
  }
  check(p.score.id);
  for (const line of staffs(p.score)) {
    check(line.id);
    for (const m of line.measures) {
      check(m.id);
      for (const v of m.voices) {
        check(v.id);
        for (const e of v.events) check(e.id);
      }
    }
  }
}

/** O projeto anterior já foi validado. Só a voz escolhida pode ser escrita.
 * Os demais compassos e pautas permanecem compartilhados, inclusive no histórico. */
export function writePosition(p: Project, position: Position, input: Input, midi: number) {
  const original = staffOf(p, position.voiceId);
  const part = partFor(p.score, original.id);
  const { m, v } = locate(p, position.voiceId, position.start);
  const index = m.voices.indexOf(v);
  const voice = structuredClone(v);
  const measure = { ...m, voices: m.voices.map(item => item === v ? voice : item) };
  const measures = original.measures.map(item => item === m ? measure : item);
  const next = original === part ? { ...part, measures } : {
    ...part, staves: part.staves!.map(s => s === original ? { ...s, measures } : s),
  };
  const score = {
    ...p.score, revision: p.score.revision + 1,
    parts: p.score.parts.map(item => item === part ? next : item),
  };
  const draft: Project = { ...p, score };
  const pos = put(draft, position, input, midi);
  const profile = instrumentFor(p, original.id);
  for (const event of voice.events) {
    if (event.kind !== "note") continue;
    if (profile.strings) {
      fitTab(profile, event);
      validateTab(profile, event);
    }
    if (event.hit) {
      const hit = profile.kit?.find(h => h.id === event.hit);
      if (!hit || hit.midi !== event.midi || hit.head !== (event.head ?? "normal"))
        throw new Error("Escolha o golpe e a cabeça no mapa de percussão.");
    }
  }
  parseScore({
    ...score, parts: [{ ...original, staves: undefined, instrumentId:part.instrumentId,
      measures: [{ ...measure, voices:[voice] }] }],
  });
  uniqueAdditions(p, v, voice);
  const issues = ties({ ...original, measures }, index);
  if (issues.length) {
    const existing = new Set(ties(original, index));
    if (issues.some(id => !existing.has(id))) throw new Error("Remova a ligadura antes de alterar a nota ligada.");
  }
  return { p: draft, pos };
}

export function transposeProject(p: Project, delta: number) {
  if (!Number.isInteger(delta) || Math.abs(delta)>24) throw new Error("Escolha até 24 semitons inteiros.");
  const result = structuredClone(p);
  function move(midi: number) {
    const n = midi + delta;
    if (n < 0 || n > 127) throw new Error("A transposição excede a extensão MIDI.");
    return n;
  }
  for (const line of staffs(result.score)) {
    const profile = instrumentFor(result, line.id);
    if (profile.percussion) continue;
    for (const [index, bar] of line.measures.entries()) {
      if (bar.key || index === 0) bar.key = keyFor(bar.key ?? "C", delta);
      for (const voice of bar.voices) for (const note of voice.events) {
        if (note.kind !== "note") continue;
        note.midi = move(note.midi);
        if (note.extra) note.extra = note.extra.map(move);
        if (note.grace) note.grace = note.grace.map(move);
        delete note.accidental;
        if (note.chord) {
          const chord = analyzeChord(note.chord, delta);
          if (chord.review) throw new Error("Revise a cifra no compasso " + (index+1) + " antes de transpor.");
          note.chord = chord.text;
        }
        if (profile.strings) fitTab(profile, note);
      }
    }
  }
  result.score.revision++;
  return parseProject(result);
}

/** Em outra parte a afinação e o mapa do destino prevalecem sobre a origem. */
export function pasteRegion(p: Project, ids: string[], target: Position) {
  const previous = locate(p, target.voiceId, target.start).v;
  const existing = new Set(previous.events.map(e => e.id));
  const score = copyRegion(p.score, ids, target);
  const result = { ...p, score: { ...score, revision: score.revision + 1 } };
  const profile = instrumentFor(result, staffOf(result, target.voiceId).id);
  const { v } = locate(result, target.voiceId, target.start);
  for (const note of v.events) {
    if (existing.has(note.id) || note.kind !== "note") continue;
    if (note.hit && !profile.kit?.some(h => h.id === note.hit && h.midi === note.midi &&
        h.head === (note.head ?? "normal"))) {
      throw new Error("O golpe selecionado não existe no mapa de destino.");
    }
    if (profile.strings) fitTab(profile, note);
    else {
      delete note.tab;
      delete note.extraTabs;
    }
  }
  return parseProject(result);
}
