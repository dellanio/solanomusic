import { expect, test } from "vitest";
import { createScore, instrumentFor, writeAt } from "../../src/web/music";
import { parseProject } from "../../src/core/archive";
import { profile } from "../../src/core/instruments/profile";
import { staffs } from "../../src/core/model";

const api = import.meta.glob<Record<string, any>>("../../src/web/ensemble/*.ts",{eager:true})["../../src/web/ensemble/formation.ts"];

test("SM-36 trocar o instrumento mantém a altura por padrão e permite conservar a escrita", () => {
  const p = createScore("Dueto",["flute","clarinet"],2);
  const part = p.score.parts[1]!;
  const v = part.measures[0]!.voices[0]!;
  writeAt(v,[0,1],[1,4],60);
  api?.replaceInstrument(p,part.id,profile("alto"),"concert");
  expect(instrumentFor(p,part.id).id).toBe("alto");
  expect(v.events[0]).toMatchObject({midi:60});
  api?.replaceInstrument(p,part.id,profile("flute"),"written");
  expect(v.events[0]).toMatchObject({midi:69});
  expect(parseProject(p)).toEqual(p);
});

test("SM-36 ao trocar o piano bloquear a perda de uma mão já preenchida", () => {
  const p = createScore("Piano","piano");
  writeAt(staffs(p.score)[1]!.measures[0]!.voices[0]!,[0,1],[1,4],48);
  expect(()=>api?.replaceInstrument(p,p.score.parts[0]!.id,profile("flute"),"concert")).toThrow(/pauta/i);
  expect(staffs(p.score)).toHaveLength(2);
});

test("SM-37 afinar uma parte não altera o segundo violão nem o catálogo",()=>{
  const p = createScore("Violões",["guitar","guitar"]);
  const a=p.score.parts[0]!, b=p.score.parts[1]!;
  const voice=a.measures[0]!.voices[0]!;
  writeAt(voice,[0,1],[1,4],40);
  Object.assign(voice.events[0]!,{tab:{string:6,fret:0}});
  const tuning = [64,59,55,50,45,38];
  api?.tunePart(p,a.id,tuning,0,"position");
  expect(instrumentFor(p,a.id).strings?.[5]).toBe(38);
  expect(instrumentFor(p,b.id).strings?.[5]).toBe(40);
  expect(profile("guitar").strings?.[5]).toBe(40);
  expect(voice.events[0]).toMatchObject({midi:38});
  expect(parseProject(p)).toEqual(p);
});
