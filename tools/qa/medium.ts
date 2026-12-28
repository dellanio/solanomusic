import assert from "node:assert/strict";
import { parseProject, type Project } from "../../src/core/archive";
import { fraction } from "../../src/core/time";
import { reference } from "../../tests/workers/audio/sample";

// 1.440 compassos de pauta, 80 com seis pulsos e 1.360 com sete.
// Cada compasso soma oito colcheias. A semínima a 96 resulta em 300 s.
export function medium(editable = false): Project {
  const p = reference(120);
  if (editable) {
    p.score.id = "qa-media";
    p.score.title = "Prova local";
    p.layouts.view = "concert";
  }
  const originals = p.score.parts;
  const parts = [...originals, ...structuredClone(originals)];
  let serial = 0;
  for (const [staff, part] of parts.entries()) {
    part.id = "part-" + staff;
    for (const [i, bar] of part.measures.entries()) {
      const source = bar.voices[0]!.events[0]!;
      assert.equal(source.kind, "note");
      const midi = source.midi;
      bar.id = "m-" + staff + "-" + i;
      const count = i * 12 + staff < 80 ? 6 : 7;
      const first = editable && i === 0 && staff === 0;
      let cursor = 0;
      bar.voices = [{
        id: "voice-" + bar.id,
        events: Array.from({ length: count }, (_, n) => {
          const length = first ? (n < 2 ? 2 : 1) : (n < 2 * count - 8 ? 1 : 2);
          const start = fraction(cursor, 8);
          cursor += length;
          const item = { id: "note-" + ++serial, start, duration: fraction(length, 8) };
          if (first && n < 2) return { ...item, kind: "rest" as const, hidden: false };
          return { ...item, kind: "note" as const, midi };
        }),
      }];
    }
  }
  p.score.parts = parts;
  p.layouts.breaks = [parts[0]!.measures[0]!.id];
  assert.equal(serial, 10000);
  return parseProject(p);
}
