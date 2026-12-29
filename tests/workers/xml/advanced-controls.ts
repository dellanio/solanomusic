import { ensureVoice } from "../../../src/core/voices";
import { example } from "../../core/play/sample";
import { fraction } from "../../../src/core/time";
import type { MusicEvent } from "../../../src/core/model";
import { guitar, verses } from "./controls";

export function fiveInFour() {
  const project = verses();
  const first = project.score.parts[0]!.measures[0]!.voices[0]!;
  first.lyricLanguages = ["pt-BR", "fr"];
  const group = Array.from({ length: 5 }, (_, i): MusicEvent => {
    const base = {
      id: "grupo-" + i, start: fraction(i, 20), duration: [1, 20] as const, tuplet: "cinco",
      ratio: { actual: 5, normal: 4, unit: 16 },
    };
    if (i === 2) return { ...base, kind: "rest", hidden: false };
    return { ...base, kind: "note", midi: 64, ...(i === 0 ? { lyrics: ["A‿e", "Un"] } : {}) };
  });
  first.events.splice(0, 1, ...group);
  return project;
}

export function diagram() {
  const project = guitar();
  const voice = project.score.parts[0]!.measures[0]!.voices[0]!;
  const event = voice.events[0]!;
  if (event.kind !== "note") throw new Error("Controle sem acorde.");
  event.chord = "G";
  event.diagram = {
    strings: [64, 59, 55, 50, 45, 40], capo: 2, firstFret: 1,
    frets: [1, 1, 2, 3, 3, 1], fingers: [1, 1, 2, 3, 4, 1],
    barre: { from: 1, to: 6, fret: 1, finger: 1 },
  };
  return project;
}

export function fullPiano() {
  const { p, part } = example(2);
  for (const [s, line] of [part, ...part.staves!].entries()) {
    ensureVoice(p, line.id, 8);
    for (const [i, bar] of line.measures.entries()) {
      for (const [v, voice] of bar.voices.entries()) {
        voice.events = [{
          id: "n-" + [s, i, v].join("-"), kind: "note", start: [0, 1], duration: [1, 1],
          midi: 60 - s * 24 + v + i, marks: i === 0 ? ["slur"] : [],
          ...(v === 7 ? { crossStaff: true, lyrics: [s ? "Grave" : "Agudo"] } : {}),
        }];
      }
    }
  }
  return p;
}
