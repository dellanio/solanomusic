import { parseProject } from "../../src/core/archive";
import { parseChord } from "../../src/core/harmony";
import { createScore, writeAt } from "../../src/web/music";

/** A 3ª voz atravessa a mudança de 5/8 para 7/8 com duas alturas ligadas.
 * O Mi é a primeira corda solta e depois a segunda, casa 5. */
export function tiedGuitar(id = "guitar") {
  const p = createScore("Duas digitações", [id, id], 2);
  for (const part of p.score.parts) {
    for (const [i, bar] of part.measures.entries()) {
      bar.meter = [i ? 7 : 5, 8];
      bar.groups = i ? [3,2,2] : [2,3];
      for (const voice of bar.voices) voice.events[0]!.duration = bar.meter;
    }
  }
  for (const [i, bar] of p.score.parts[0]!.measures.entries()) {
    const v = bar.voices[2]!;
    const id = writeAt(v, i ? [0,1] : [3,8], i ? [3,8] : [1,4], 64);
    const note = v.events.find(e=>e.id===id)!;
    Object.assign(note, {
      tab: i ? { string:2, fret:5 } : { string:1, fret:0 },
      extra:[55], extraTabs:[{string:3,fret:0}],
      ...(!i && { marks:["tie"], lyrics:["Ar"], chord:"Mi/Sol", chordAnalysis:parseChord("Mi/Sol") }),
    });
  }
  return parseProject(p);
}
