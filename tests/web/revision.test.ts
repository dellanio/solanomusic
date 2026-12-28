import { expect, test } from "vitest";
import { parseProject, type Project } from "../../src/core/archive";
import { type Voice } from "../../src/core/model";
import { connect } from "../../src/core/ties";
import { createScore, writeAt } from "../../src/web/music";
import { defaults, type Position } from "../../src/web/edit";

type Revision = {
  writePosition: (p:Project, position:Position, input:typeof defaults, midi:number) => {p:Project; pos:Position};
  transposeProject: (p:Project, delta:number) => Project;
  pasteRegion: (p:Project, ids:string[], target:Position) => Project;
};
const ops=import.meta.glob<Revision>("../../src/web/revision.ts",{eager:true})["../../src/web/revision.ts"];
const at = (voice: Voice):Position => ({ voiceId:voice.id, start:[0,1], ids:[] });
function note(voice: Voice, midi:number) {
  writeAt(voice,[0,1],[1,1],midi);
  const e=voice.events[0]!;
  if (e.kind!=="note") throw Error("Falta nota de teste");
  return e;
}

test("SM-58 editar no piano copia somente a voz afetada e preserva os estados anteriores",()=>{
  expect(ops?.writePosition).toBeTypeOf("function");
  const p=createScore("Cópia",["piano","clarinet"],3);
  const before=structuredClone(p);
  const piano=p.score.parts[0]!;
  const bars=piano.staves![0]!.measures;
  const v=bars[1]!.voices[0]!;
  const result=ops!.writePosition(p,at(v),defaults,48);
  const revised=result.p.score.parts[0]!.staves![0]!.measures;
  expect(revised[1]!.voices[0]!.events[0]).toMatchObject({id:result.pos.ids[0],midi:48});
  expect(revised[0]).toBe(bars[0]);
  expect(revised[1]!.voices[1]).toBe(bars[1]!.voices[1]);
  expect(result.p.score.parts[1]).toBe(p.score.parts[1]);
  expect(result.p.score.parts[0]!.measures).toBe(piano.measures);
  expect(result.p.score.revision).toBe(1);
  expect(p).toEqual(before);
  expect(parseProject(result.p)).toEqual(result.p);
});

test("SM-58 rejeita a alteração de uma altura ligada a partir do compasso anterior",()=>{
  expect(ops?.writePosition).toBeTypeOf("function");
  const p=createScore("Entre barras","flute",2);
  const [a,b]=p.score.parts[0]!.measures.map(m=>m.voices[0]!) as [Voice,Voice];
  const source=note(a,60);
  const destination=note(b,60);
  a.events[0]=connect(source,destination,"tie");
  expect(a.events[0]!.marks).toContain("tie");
  const before=structuredClone(p);
  expect(()=>ops!.writePosition(p,at(b),defaults,61)).toThrow(/ligadura/i);
  expect(p).toEqual(before);
});

test("SM-05 transpor a grade move tonalidade, cifras, acorde, ornamento e preserva a bateria",()=>{
  expect(ops?.transposeProject).toBeTypeOf("function");
  const p=createScore("Transposição",["clarinet","kit"],2);
  const wind=p.score.parts[0]!.measures[0]!;
  const main=note(wind.voices[0]!,60);
  Object.assign(main,{extra:[64],chord:"C/G",grace:[59]});
  wind.key="C";
  note(p.score.parts[1]!.measures[0]!.voices[0]!,38);
  const before=structuredClone(p);
  const after=ops!.transposeProject(p,2);
  const bar=after.score.parts[0]!.measures[0]!;
  expect(bar.key).toBe("D");
  expect(bar.voices[0]!.events[0]).toMatchObject({midi:62,extra:[66],chord:"D/A",grace:[61]});
  expect(after.score.parts[1]).toEqual(before.score.parts[1]);
  expect(p).toEqual(before);
  expect(parseProject(after)).toEqual(after);
  main.grace=[127];
  expect(()=>ops!.transposeProject(p,2)).toThrow(/MIDI/);
  expect(main.midi).toBe(60);
});

test("M05 a mesma altura em outra parte descarta apenas a digitação que não se aplica",()=>{
  expect(ops?.pasteRegion).toBeTypeOf("function");
  const p=createScore("Copiar",["guitar","flute"],1);
  const from=p.score.parts[0]!.measures[0]!.voices[0]!;
  const to=p.score.parts[1]!.measures[0]!.voices[0]!;
  const source=note(from,64);
  source.tab={string:1,fret:0};
  const after=ops!.pasteRegion(p,[source.id],at(to));
  const event=after.score.parts[1]!.measures[0]!.voices[0]!.events[0]!;
  expect(event).toMatchObject({kind:"note",midi:64});
  expect(event).not.toHaveProperty("tab");
  expect(event.id).not.toBe(source.id);
  expect(source.tab).toEqual({string:1,fret:0});
  expect(to.events[0]!.kind).toBe("rest");
  expect(parseProject(after)).toEqual(after);
});
