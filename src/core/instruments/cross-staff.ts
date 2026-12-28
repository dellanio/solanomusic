import type { Project } from "../archive";
import type { MusicEvent, Part, Score, Staff } from "../model";

type Note = Extract<MusicEvent, { kind: "note" }>;

export type CrossStaffMove = {
  /** O evento e a voz pertencem sempre à pauta de origem. */
  note: Note;
  from: string;
  to: string;
  voiceId: string;
  voice: number;
};

export function canCrossStaff(p: Project, staffId: string): boolean {
  const part = p.score.parts.find(item=>item.id===staffId || item.staves?.some(staff=>staff.id===staffId));
  return part?.staves?.length === 1 && part.staves[0]!.measures.length === part.measures.length;
}

function otherStaff(part: Part, origin: Staff, index: number) {
  if (part.staves?.length !== 1) throw new Error("Escolha uma parte de duas pautas para transferir a nota.");
  const target = part === origin ? part.staves[0]! : part;
  if (!target.measures[index]) throw new Error("O compasso de destino não existe na outra pauta.");
  return target;
}

/** A marca é relativa à parte. Não há um segundo evento, nem referência a
 * copiar ou atualizar ao renomear a pauta. A revisão pertence ao editor. */
export function setCrossStaff(p: Project, eventId: string, other: boolean): void {
  for (const part of p.score.parts) for (const staff of [part, ...(part.staves ?? [])]) {
    for (const [index, measure] of staff.measures.entries()) for (const voice of measure.voices) {
      const note = voice.events.find(event=>event.id===eventId);
      if (!note) continue;
      if (note.kind !== "note") throw new Error("Escolha uma nota em vez de uma pausa.");
      if (other) {
        otherStaff(part, staff, index);
        note.crossStaff = true;
      } else {
        delete note.crossStaff;
      }
      return;
    }
  }
  throw new Error("A nota já não existe na partitura.");
}

/** Índice de compasso e posição da voz a partir de zero. A partitura não
 * recebe nenhuma das alterações transitórias de formatação ou de desenho. */
export function crossStaffMoves(part: Part, index: number): CrossStaffMove[] {
  if (!Number.isInteger(index) || !part.measures[index]) throw new Error("Escolha um compasso existente.");
  const moves: CrossStaffMove[] = [];
  for (const staff of [part, ...(part.staves ?? [])]) {
    const bar = staff.measures[index];
    if (!bar) throw new Error("Falta o compasso correspondente na outra pauta.");
    for (const [voice, line] of bar.voices.entries()) for (const note of line.events) {
      if (note.kind !== "note" || !note.crossStaff) continue;
      moves.push({ note, from:staff.id, to:otherStaff(part, staff, index).id, voiceId:line.id, voice });
    }
  }
  return moves;
}

/** Usado por validateGrid. Apenas tipos são importados do modelo e do arquivo. */
export function validateCrossStaff(score: Score): void {
  for (const part of score.parts) {
    // Qualquer nota de uma parte com duas pautas alinhadas tem contraparte.
    if (part.staves?.length === 1 && part.staves[0]!.measures.length === part.measures.length) continue;
    for (const staff of [part, ...(part.staves ?? [])]) {
      for (const [index, bar] of staff.measures.entries()) for (const voice of bar.voices) {
        if (voice.events.some(event=>event.kind === "note" && event.crossStaff)) {
          otherStaff(part, staff, index);
        }
      }
    }
  }
}
