import { parseProject } from "../../../src/core/archive";
import { fraction } from "../../../src/core/time";
import { reference } from "./sample";

// A mesma grade F02. Uma colcheia de cada parte em sequência e duas de silêncio.
// Assim o leitor independente verifica o som de cada faixa, inclusive a bateria.
export function staggered() {
  const p = reference(1);
  p.layouts.bpm = 120;
  p.score.parts.forEach((part, i) => {
    const v = part.measures[0]!.voices[0]!;
    const note = v.events[0]!;
    note.start = fraction(i, 8);
    note.duration = [1, 8];
    if (i) v.events.unshift({
      id: "antes-" + i, kind: "rest", start: [0,1], duration: fraction(i,8), hidden: false,
    });
    v.events.push({
      id: "depois-" + i, kind: "rest", start: fraction(i+1,8), duration: fraction(7-i,8), hidden: false,
    });
  });
  return parseProject(p);
}

/** A voz só entra no segundo compasso. O timbre não está disponível. */
export function delayedVoice() {
  const p = reference(2);
  p.instruments[4]!.sound = "none";
  p.score.parts[4]!.measures[0]!.voices[0]!.events = [
    { kind: "rest", hidden: false, id: "espera", start: [0,1], duration: [1,1] },
  ];
  return parseProject(p);
}
