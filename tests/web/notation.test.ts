import { expect, test } from "vitest";
import { byId, searchCommands } from "../../src/web/catalog";
import { defaults, duration } from "../../src/web/edit";
import { createScore } from "../../src/web/music";
import former from "../fixtures/commands-030.json";
import type { Project } from "../../src/core/archive";

test("SM-11 as duas paletas preservam todas as ações originais e oferecem a nova escrita",()=>{
  expect(former).toHaveLength(160);
  expect(former.filter(id=>!byId.has(id))).toEqual([]);
  for(const [q,id] of [
    ["breve","duration-0.5"],["voz 8","voice-8"],["estrutura","action-measures"],
    ["quiáltera personalizada","action-tuplet"],["unir barras","action-beamJoin"],
    ["separar barras","action-beamBreak"],["barras automáticas","action-beamAuto"],
  ] as const) expect.soft(searchCommands(q).map(item=>item.id),q).toContain(id);
});

test("SM-02 a breve e seus três pontos têm duração racional sem arredondamento",()=>{
  expect(duration({...defaults,unit:0.5})).toEqual([2,1]);
  expect(duration({...defaults,unit:0.5,dots:3})).toEqual([15,4]);
});

test("SM-09 acrescenta as vozes necessárias na pauta selecionada, sem apagar compasso parcial ou escrita de outra mão",()=>{
  const p=createScore("Vozes do piano","piano",2),part=p.score.parts[0]!,other=part.staves![0]!;
  const first=other.measures[0]!;
  first.pickup=[1,16];
  for(const v of first.voices)v.events[0]!.duration=[1,16];
  part.measures[0]!.pickup=[1,16];
  for(const v of part.measures[0]!.voices)v.events[0]!.duration=[1,16];
  const before=structuredClone(p);
  type Voices={ensureVoice:(p:Project,staffId:string,number:number)=>void};
  const entry=import.meta.glob<Voices>("../../src/core/voices.ts",{eager:true})["../../src/core/voices.ts"];
  expect(entry?.ensureVoice).toBeTypeOf("function");
  entry!.ensureVoice(p,other.id,8);
  expect(part.measures).toEqual(before.score.parts[0]!.measures);
  expect(other.measures.map(bar=>bar.voices.length)).toEqual([8,8]);
  expect(other.measures[0]!.voices[7]!.events).toMatchObject([{duration:[1,16],start:[0,1],kind:"rest"}]);
  expect(()=>entry!.ensureVoice(p,other.id,9)).toThrow(/oito|8/);
  const changed=structuredClone(p);
  entry!.ensureVoice(p,other.id,7);
  expect(p).toEqual(changed);
});
