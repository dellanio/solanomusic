import type { Measure, MusicEvent } from "./model";

// A reprodução lê estes sinais na fronteira do compasso, mesmo quando
// foram selecionados sobre uma figura no meio da voz.
const opening = new Set(["segno", "coda", "volta1", "volta2", "repeatStart"]);
const closing = new Set(["fine", "dc", "ds", "toCoda", "repeatEnd", "repeatBoth"]);
export const isMeasureSign = (mark: string) => opening.has(mark) || closing.has(mark);

function transfer(events: MusicEvent[], signs: Set<string>, target: MusicEvent[], index: number) {
  const moved = new Set<string>();
  for (const [i, event] of events.entries()) {
    if (!event.marks?.some(mark => signs.has(mark))) continue;
    const copy = { ...event };
    const keep: string[] = [];
    for (const mark of event.marks) {
      if (signs.has(mark)) moved.add(mark);
      else keep.push(mark);
    }
    if (keep.length) copy.marks = keep;
    else delete copy.marks;
    events[i] = copy;
  }
  if (!moved.size) return;
  const anchor = target[index]!;
  const marks = [...new Set([...(anchor.marks ?? []), ...moved])];
  if (marks.length > 64) throw new Error("Libere espaço para os sinais de salto na divisão.");
  target[index] = { ...anchor, marks };
}

/** Só os vetores de trabalho mudam. As notas que estavam na obra continuam intactas. */
export function splitSigns(left: MusicEvent[], right: MusicEvent[]) {
  transfer(right, opening, left, 0);
  transfer(left, closing, right, right.length - 1);
}

export function checkJoinedSigns(left: Measure, right: Measure) {
  const has = (bar: Measure, signs: Set<string>) => bar.voices.some(voice =>
    voice.events.some(event => event.marks?.some(mark => signs.has(mark))),
  );
  if (has(left, closing) || has(right, opening)) {
    throw new Error("A união deslocaria um sinal de salto ou de casa. Revise a divisão entre os compassos.");
  }
}
