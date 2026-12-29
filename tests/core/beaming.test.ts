import { expect, test } from "vitest";
import type { Measure, MusicEvent } from "../../src/core/model";
import { fraction } from "../../src/core/time";

type Layout = { beamRuns:(bar:Pick<Measure,"meter"|"groups">, events:MusicEvent[])=>number[][] };
const mod = import.meta.glob<Layout>("../../src/core/beaming.ts",{eager:true})["../../src/core/beaming.ts"];
const eighths = (n:number):MusicEvent[]=>Array.from({length:n},(_,i)=>({
  kind:"note", midi:64, start:fraction(i,8), duration:[1,8], id:"e"+i,
}));

test("SM-17 as barras distinguem 6/8 de 3/4 e repartem 7/8 em 2+2+3",()=>{
  expect(mod?.beamRuns).toBeTypeOf("function");
  const run=mod!.beamRuns;
  expect(run({meter:[6,8]},eighths(6))).toEqual([[0,1,2],[3,4,5]]);
  expect(run({meter:[3,4]},eighths(6))).toEqual([[0,1],[2,3],[4,5]]);
  expect(run({meter:[7,8],groups:[2,2,3]},eighths(7))).toEqual([[0,1],[2,3],[4,5,6]]);
});
test("SM-17 barras manuais não atravessam pausas e o pulso seguinte continua ancorado",()=>{
  expect(mod?.beamRuns).toBeTypeOf("function");
  const events=eighths(8);
  events[2]!.beam="join";
  events[3]!.beam="break";
  events[4]={kind:"rest",hidden:true,id:"r",start:[1,2],duration:[1,8]};
  events[5]!.beam="join";
  expect(mod!.beamRuns({meter:[4,4]},events)).toEqual([[0,1,2],[6,7]]);
});
