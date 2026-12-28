import { expect, test } from "vitest";
import { readProject, writeProject, parseProject } from "../../src/core/archive";
import { createScore, writeAt } from "../../src/web/music";
import { isolateExercise } from "../../src/core/exercises";
import { applyOverride, partView } from "../../src/layout/part";
import { effectivePositions, placeIndication } from "../../src/layout/positions";
import { midiBytes } from "../../src/core/play/midi";

function source() {
  const p=createScore("Marcas",["flute","clarinet"],4);
  const part=p.score.parts[1]!;
  const [m]=part.measures;
  const voice=m!.voices[0]!;
  const eventId=writeAt(voice,[0,1],[1,4],60);
  Object.assign(voice.events[0]!,{chord:"C",text:"Com calma",marks:["mf"]});
  p.layouts.breaks.push(p.score.parts[0]!.measures[2]!.id);
  const rule={eventId,feature:"text",side:"above" as const,dx:1,dy:2,visible:true};
  return {p,part,rule};
}

test("SM-50 · a grade empresta posições à parte até a primeira exceção, restaurar uma preserva as outras",async()=>{
  const {p,part,rule}=source();
  const initial=structuredClone(p);
  const before=midiBytes(p);
  const local={...rule,visible:false};
  const dynamic={...rule,feature:"mark:mf",side:"below" as const};
  placeIndication(p,undefined,rule);
  expect(effectivePositions(p,part.id)).toEqual([rule]);
  expect(effectivePositions(partView(p,part.id),part.id)).toEqual([rule]);
  expect(effectivePositions(partView(p,p.score.parts[0]!.id))).toEqual([]);
  expect(effectivePositions(p,p.score.parts[0]!.id)).toEqual([]);
  placeIndication(p,part.id,local);
  placeIndication(p,part.id,dynamic);
  expect(effectivePositions(p,part.id)).toEqual([local,dynamic]);
  expect(effectivePositions(p)).toEqual([rule]);
  expect(await readProject(await writeProject(p))).toEqual({status:"ok",project:p});
  expect(effectivePositions(isolateExercise(p,1),part.id)).toEqual([]);
  expect(effectivePositions(partView(p,part.id),part.id)).toEqual([local,dynamic]);
  placeIndication(p,part.id,{eventId:rule.eventId,feature:"text"});
  expect(effectivePositions(p,part.id)).toEqual([rule,dynamic]);
  expect(midiBytes(p)).toEqual(before);
  expect(p.score).toEqual(initial.score);
  applyOverride(p,part.id,null);
  expect(effectivePositions(p,part.id)).toEqual([rule]);
});

test("SM-50 · não aceitar repetição, deslocamento exagerado ou indicação ligada à parte errada",()=>{
  const {p,part,rule}=source();
  const before=structuredClone(p);
  for(const change of [[rule,rule],[{...rule,dx:32}],[{...rule,side:"any"}],
    [{...rule,eventId:"desconhecido"}],[{...rule,feature:"mark:ff"}]]){
    expect(()=>parseProject({...p,layouts:{...p.layouts,overrides:[{partId:part.id,positions:change}]}})).toThrow();
  }
  expect(()=>placeIndication(p,p.score.parts[0]!.id,rule)).toThrow();
  expect(p).toEqual(before);
});
