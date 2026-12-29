import { parseProject, type Project } from "../../src/core/archive";
import type { Fraction } from "../../src/core/time";

export const sizes = {
  small: { staves: 2, measures: 32, events: 400 },
  large: { staves: 32, measures: 300, events: 60000 },
};
export type Size = keyof typeof sizes;

// IDs de 36 caracteres como nas inserções do editor, repetíveis só nesta prova.
function identifiers() {
  let word = 58;
  function hex() {
    word = (Math.imul(word, 1664525) + 1013904223) >>> 0;
    return word.toString(16).padStart(8, "0");
  }
  return () => hex() + "-" + hex().slice(0, 4) + "-4" + hex().slice(0, 3) +
    "-8" + hex().slice(0, 3) + "-" + hex() + hex().slice(0, 4);
}

type Beat = [Fraction, Fraction];
const whole: Beat[] = [[[0, 1], [1, 1]]];
const halves: Beat[] = [[[0, 1], [1, 2]], [[1, 2], [1, 2]]];
const split: Beat[] = [[[0, 1], [1, 4]], [[1, 4], [1, 4]], [[1, 2], [1, 2]]];

/** Quatro vozes de controle com alturas fixas e seis eventos por compasso.
 * A divisão de uma mínima a cada quatro compassos completa a contagem. */
export function specimen(size: Size, revision = 1): Project {
  const { staves, measures } = sizes[size];
  const id = identifiers();
  const parts = Array.from({ length: staves }, () => ({
    id: id(), instrumentId: "controle",
    measures: Array.from({ length: measures }, (_, bar) => ({
      id: id(), meter: [4, 4],
      voices: [bar % 4 === 0 ? split : halves, halves, whole, whole].map((beats, index) => ({
        id: id(),
        events: beats.map(([start, duration]) => ({
          id: id(), kind: "note", midi: [72, 67, 64, 48][index]!, start, duration,
        })),
      })),
    })),
  }));
  return parseProject({
    score: { id: "qa-" + size, title: size === "small" ? "Prova pequena" : "Prova grande", revision, parts },
    instruments: [{ id: "controle", name: "Pulsação", writtenOffset: 0 }],
    layouts: { view: "concert", bpm: 96, breaks: [parts[0]!.measures[0]!.id], overrides: [{ paper: "A4" }] },
  });
}

export async function inspect(project: Project) {
  let events = 0;
  for (const part of project.score.parts) for (const m of part.measures) {
    for (const v of m.voices) events += v.events.length;
  }
  const data = new TextEncoder().encode(JSON.stringify(project));
  const hash = await crypto.subtle.digest("SHA-256", data);
  return {
    size: { staves: project.score.parts.length, measures: project.score.parts[0]!.measures.length, events },
    bytes: data.byteLength, revision: project.score.revision,
    sha256: Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join(""),
  };
}
