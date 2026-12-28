import { expect, test } from "vitest";
import { prepareStudy, pulses } from "../../src/core/play/study";
import { audioPlan } from "../../src/core/play/plan";
import { createScore, appendExercise } from "../../src/web/music";

test("SM-20 só a prévia com metrônomo pode tocar um exercício inteiro de pausas",()=>{
  const p=createScore("Pulsação da turma","flute",2);
  appendExercise(p,p.score.parts[0]!.id);
  const before=structuredClone(p);
  const range={startMeasure:2,endMeasure:3};
  expect(()=>audioPlan(p,range)).toThrow(/Insira uma nota/);
  expect(()=>prepareStudy(p,range)).toThrow(/Insira uma nota/);
  const options={...range,metronome:true};
  const result=prepareStudy(p,options);
  expect(result.notes).toHaveLength(0);
  expect(result.bars.map(b=>b.index)).toEqual([2,3]);
  const clicks=[...pulses(result,options,0)];
  expect(clicks).toHaveLength(8);
  expect(clicks.flatMap((c,i)=>c.strong?[i]:[])).toEqual([0,4]);
  expect(result.seconds).toBeCloseTo(8*60/(p.layouts.bpm??96));
  expect(p).toEqual(before);
});
