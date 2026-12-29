import { expect, test } from "vitest";
import { playerCues, playerPlan, previewPlayer } from "../../../src/core/instruments/players";
import { midiBytes } from "../../../src/core/play/midi";
import { fraction } from "../../../src/core/time";
import { createScore, writeAt } from "../../../src/web/music";

const first={id:"sopro-A",name:"Estante A"};
const second={id:"sopro-B",name:"Estante B"};
const at=(n:number)=>({index:0,at:fraction(n,4)});
function relay() {
  let p=createScore("Revezamento",["flute","clarinet"],1);
  const [flute,clarinet]=p.score.parts;
  for (const n of [0,1,2]) writeAt(flute!.measures[0]!.voices[0]!,at(n).at,[1,4],60);
  const original=midiBytes(p);
  for (const [n,player] of [first,second,first].entries()) {
    p=previewPlayer(p,{partId:flute!.id,player,from:at(n),to:at(n+1)}).project;
  }
  return {p,original,fluteId:flute!.id,clarinetId:clarinet!.id};
}

test("SM-36 · a primeira pessoa é identificada de novo quando retoma a mesma parte após outra pessoa",()=>{
  const {p,original,fluteId}=relay();
  const cues=playerCues(p,fluteId);
  expect(cues.map(c=>[c.playerId,c.kind,c.at,c.gap])).toEqual([
    [first.id,"entry",[0,1],null], [second.id,"entry",[1,4],null], [first.id,"entry",[1,2],null],
  ]);
  expect(cues[2]!.label).toMatch(/Estante A.*flauta/i);
  expect(playerPlan(p,first.id).warnings).toEqual([]);
  expect(midiBytes(p)).toEqual(original);
});

test("SM-36 · tocar outro instrumento durante o revezamento exige a troca no retorno",()=>{
  const {p,fluteId,clarinetId}=relay();
  writeAt(p.score.parts[1]!.measures[0]!.voices[0]!,[1,4],[1,4],64);
  const {project,plan}=previewPlayer(p,{partId:clarinetId,player:first,from:at(1),to:at(2)});
  expect(plan.cues.map(c=>c.kind)).toEqual(["entry","change","change"]);
  expect(plan.warnings).toHaveLength(2);
  const last=playerCues(project,fluteId).at(-1)!;
  expect(last.label).toMatch(/Estante A.*trocar para.*flauta/i);
  expect(last.gap).toEqual([0,1]);
});
