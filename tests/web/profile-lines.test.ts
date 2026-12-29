import { expect, test } from "vitest";
import { parseProject } from "../../src/core/archive";
import { updatePlayers } from "../../src/web/ensemble/Players";
import { createScore } from "../../src/web/music";

function request(lines: number) {
  const fields = new FormData();
  for (const [name,value] of Object.entries({
    instrument:"custom", custom:"Peça de estudo", action:"add", clef:"percussion",
    offset:"0", low:"36", high:"96", lines:String(lines), sound:"synth", view:"written",
  })) fields.set(name,value);
  return fields;
}

test("SM-36 · o cadastro novo pede de uma a cinco linhas sem restringir perfis já salvos",()=>{
  const p=createScore("Cadastro","flute",1);
  const first=p.score.parts[0]!;
  const before=structuredClone(p);
  for (const n of [6,24,0,1.5]) {
    expect(()=>updatePlayers(p,first.id,request(n))).toThrow(/1.*5|cinco linhas/i);
    expect(p).toEqual(before);
  }
  for (const n of [1,2,3,4,5]) {
    const added=updatePlayers(p,first.id,request(n));
    expect(p.instruments.find(i=>i.id===added.instrumentId)?.lines).toBe(n);
  }
  const saved=p.instruments.at(-1)!;
  saved.lines=6;
  expect(parseProject(p).instruments.at(-1)?.lines).toBe(6);
});
