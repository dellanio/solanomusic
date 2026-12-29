import { parseProject } from "../../../src/core/archive";
import ensemble from "../../fixtures/ensemble.json";

/** Pulso de controle do próprio conjunto. 72 compassos de 4/4 a 96 bpm = 180 s. */
export function reference(bars = 72) {
  const p = parseProject(ensemble);
  p.layouts.bpm = 96;
  for (const part of p.score.parts) {
    const first = part.measures[0]!;
    for (let i = 1; i < bars; i++) {
      const m = structuredClone(first);
      m.id += "-" + i;
      for (const voice of m.voices) {
        voice.id += "-" + i;
        for (const event of voice.events) event.id += "-" + i;
      }
      part.measures.push(m);
    }
  }
  return p;
}
