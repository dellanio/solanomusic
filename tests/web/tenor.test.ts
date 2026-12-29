import { expect, test } from "vitest";
import { readProject, writeProject } from "../../src/core/archive";
import { coursePitches } from "../../src/core/instruments/tab";
import { midiBytes } from "../../src/core/play/midi";
import { updateCourses } from "../../src/web/ensemble/Courses";
import { createScore, instrumentFor, writeAt } from "../../src/web/music";
import { messages } from "../core/play/sample";

// C1 · A nota de cada ordem também caberia na vizinha solta. O músico
// preferiu a casa sete. O compasso 27 é o segundo do recorte.
function tenor(mode:string, fourth:number) {
  const p = createScore("Ordem grave", ["tenor-guitar","tenor-guitar"], 2);
  for (const part of p.score.parts) {
    part.measures[0]!.startNumber = 26;
    for (const m of part.measures) {
      m.meter = [7,8];
      m.groups = [3,2,2];
      for (const v of m.voices) v.events[0]!.duration = m.meter;
    }
  }
  const part = p.score.parts[0]!;
  const v = part.measures[1]!.voices[2]!;
  const id = writeAt(v,[3,8],[1,4],55);
  Object.assign(v.events.find(e=>e.id===id)!,{
    tab:{string:4,fret:7}, extra:[62], extraTabs:[{string:3,fret:7}],
  });
  const form = new FormData();
  [69,62,55,fourth].forEach((open,i)=>{
    form.set("tuning-"+(i+1),String(open));
    form.set("pair-"+(i+1),i===3 ? "12" : "single");
  });
  form.set("pos-0","4");
  form.set("pos-1","3");
  form.set("capo","1");
  form.set("retune",mode);
  function apply() {
    updateCourses(p,{voiceId:v.id,ids:[id],start:[3,8]},part.id,form);
  }
  return { p, apply, id, part };
}

test.each([
  {mode:"pitch",fourth:56,issue:/compasso 27.*voz 3.*corda 4/i},
  {mode:"position",fourth:110,issue:/compasso 27.*voz 3.*segunda corda/i},
])("C1 · $mode indica o compasso impresso e a voz da digitação impossível",({mode,fourth,issue})=>{
  const { p, apply } = tenor(mode,fourth);
  const before = structuredClone(p);
  expect(apply).toThrow(issue);
  expect(p).toEqual(before);
});

test.each([
  {mode:"pitch",main:55,extra:62,frets:[8,6]},
  {mode:"position",main:54,extra:63,frets:[7,7]},
])("C1 · $mode na última corda do violão tenor, com par, capotraste e duas escolhas manuais",async row=>{
  const { p, apply, id, part } = tenor(row.mode,46);
  const before = structuredClone(p);
  apply();
  expect(p.score.parts[1]).toEqual(before.score.parts[1]);
  expect(instrumentFor(p,p.score.parts[1]!.id)).toEqual(before.instruments[0]);
  const result = await readProject(await writeProject(p));
  if (result.status !== "ok") throw new Error("O violão tenor precisa reabrir.");
  expect(result.project).toEqual(p);
  const inst = instrumentFor(result.project,part.id);
  const note = result.project.score.parts[0]!.measures[1]!.voices[2]!.events.find(e=>e.id===id);
  expect(note).toMatchObject({midi:row.main,extra:[row.extra],tab:{string:4,fret:row.frets[0]},
    extraTabs:[{string:3,fret:row.frets[1]}]});
  expect(coursePitches(inst,{string:4,fret:row.frets[0]!})).toEqual([row.main,row.main+12]);
  const events = messages(midiBytes(result.project))[1]!;
  expect(events.filter(e=>e.status>>4===9).map(e=>[e.tick,e.data[0]])).toEqual([[4800,row.main],[4800,row.extra]]);
  expect(events.filter(e=>e.status>>4===8).map(e=>[e.tick,e.data[0]])).toEqual([[5760,row.main],[5760,row.extra]]);
});
