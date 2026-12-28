import { parseProject } from "../../../src/core/archive";
import { staffs } from "../../../src/core/model";
import { blankStaff, createScore, writeAt } from "../../../src/web/music";

/** 12 vozes, piano a quatro vozes e bateria. A 16ª só entra no compasso 2.
 * O retorno está numa parte que poderá ser omitida da entrega. */
export function concert() {
  const p = createScore("Teste / vozes", ["flute", "clarinet", "cello", "piano", "kit"], 3);
  p.layouts.bpm = 120;
  for (const [s, staff] of staffs(p.score).entries()) {
    for (const [m, bar] of staff.measures.entries()) {
      const count = [4, 4, 4, 2, 2, 1][s]!;
      for (const [v, voice] of bar.voices.slice(0, count).entries()) {
        if (s === 4 && v === 1 && m === 0) continue;
        writeAt(voice, [0,1], [1,1], s === 5 ? 38 : 48 + s * 4 + v);
        const note = voice.events[0]!;
        if (s === 0 && !v && m < 2) {
          Object.assign(note, { extra: [72] });
          if (!m) note.marks = ["tie"];
        }
        if (s === 4 && v === 1 && m === 1) note.marks = ["program:41", "ff"];
      }
    }
  }
  const kit = p.score.parts[4]!.measures;
  Object.assign(kit[1]!, { bar: "repeatEnd", bpm: 84 });
  kit[2]!.bpm = 60;
  return parseProject(p);
}

/** Uma parte importada pode, sozinha, exceder o limite de canais. */
export function fourStaves() {
  const p = createScore("Quatro pautas", "piano", 1);
  const piano = p.score.parts[0]!;
  piano.staves!.push(blankStaff(piano.measures, "treble"), blankStaff(piano.measures, "bass"));
  let pitch = 48;
  for (const staff of staffs(p.score))
    for (const voice of staff.measures[0]!.voices) writeAt(voice, [0,1], [1,1], pitch++);
  return parseProject(p);
}
