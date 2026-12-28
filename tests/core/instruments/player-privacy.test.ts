import { strFromU8, unzipSync } from "fflate";
import { expect, test } from "vitest";
import { parseProject, readProject, writeProject, type Project } from "../../../src/core/archive";
import { isolateExercise } from "../../../src/core/exercises";
import { partView } from "../../../src/layout/part";
import { createScore, writeAt } from "../../../src/web/music";
import { writeXml } from "../../../src/workers/export/xml";

const a={id:"funcao-A17",name:"Naipe A17"};
const b={id:"funcao-B23",name:"Naipe B23"};
const unused={id:"funcao-Z41",name:"Naipe Z41"};
const all=[a,b,unused];

function fixture() {
  const p=createScore("Distribuição parcial",["flute","clarinet","piano"],3);
  p.score.players=structuredClone(all);
  p.layouts.breaks=p.score.parts[0]!.measures.map(bar=>bar.id);
  p.layouts.composer="Crédito da turma";
  for (const [index,player] of [a,b].entries()) {
    const bar=p.score.parts[index]!.measures[index]!;
    bar.players=[{playerId:player.id,from:[0,1],to:[1,1]}];
    writeAt(bar.voices[0]!,[0,1],[1,4],60);
  }
  return parseProject(p);
}

async function verify(slice:Project, expected:typeof all) {
  expect(slice.score.players).toEqual(expected.length ? expected : undefined);
  for (const player of all) if (!expected.includes(player)) {
    expect(JSON.stringify(slice)).not.toContain(player.id);
    expect(JSON.stringify(slice)).not.toContain(player.name);
  }
  expect(await readProject(await writeProject(slice))).toEqual({status:"ok",project:slice});
}

test("SM-36 · cada exercício isolado contém apenas músicos com vínculo naquele exercício",async()=>{
  const p=fixture();
  const original=structuredClone(p);
  await verify(isolateExercise(p,0),[a]);
  await verify(isolateExercise(p,1),[b]);
  await verify(isolateExercise(p,2),[]);
  expect(p).toEqual(original);
});

test("SM-36 · o recorte de uma parte omite identificações das demais e mantém os compassos da grade",async()=>{
  const p=fixture();
  const original=structuredClone(p);
  for (const [index,part] of p.score.parts.entries()) {
    const view=partView(p,part.id);
    await verify(view,index===0 ? [a] : index===1 ? [b] : []);
    expect(view.score.parts[0]!.measures[0]).toBe(part.measures[0]);
    await verify(isolateExercise(view,(index+1)%3),[]);
  }
  expect(p).toEqual(original);
});

test("SM-36 · MusicXML e MXL mantêm o crédito explícito e omitem nomes e IDs de músicos",()=>{
  const p=fixture();
  for (const selected of [p,partView(p,p.score.parts[1]!.id)]) {
    for (const format of ["musicxml","mxl"] as const) {
      const {bytes,warnings}=writeXml(selected,format);
      const entries=format==="mxl" ? unzipSync(bytes) : {"documento.musicxml":bytes};
      const xml=Object.values(entries).map(value=>strFromU8(value)).join("\n");
      expect(xml).toContain('<creator type="composer">Crédito da turma</creator>');
      const exported=[xml,...Object.keys(entries),...warnings].join("\n");
      for (const player of all) {
        expect(exported).not.toContain(player.name);
        expect(exported).not.toContain(player.id);
      }
    }
  }
});
