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

test("SM-36 · a abreviação automática conserva o sexto símbolo inteiro no arquivo",()=>{
  const p=createScore("Orquestra","flute",1);
  const fields=request(5);
  fields.set("custom","Grupo𝄞 de metais");
  const part=updatePlayers(p,p.score.parts[0]!.id,fields);
  const saved=parseProject(p).instruments.find(item=>item.id===part.instrumentId);
  expect(saved?.abbr).toBe("Grupo𝄞");
});

test("SM-36 · a sugestão da busca respeita o limite do cadastro sem cortar o nome",()=>{
  const p=createScore("Orquestra","flute",1);
  const fields=request(1);
  const before=structuredClone(p);
  fields.set("custom","X".repeat(81));
  expect(()=>updatePlayers(p,p.score.parts[0]!.id,fields)).toThrow(/80/);
  expect(p).toEqual(before);
  fields.set("custom","X".repeat(80));
  fields.set("abbr","Perc.");
  updatePlayers(p,p.score.parts[0]!.id,fields);
  expect(p.instruments.at(-1)).toMatchObject({name:"X".repeat(80),abbr:"Perc."});
});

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
