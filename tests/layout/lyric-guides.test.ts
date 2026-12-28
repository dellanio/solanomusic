import { expect,test } from "vitest";
import { parseProject,readProject,writeProject } from "../../src/core/archive";
import { createScore,writeAt } from "../../src/web/music";
import { applyOverride,partView,proofPlan as proof } from "../../src/layout/part";
import { midiBytes } from "../../src/core/play/midi";
import { freezeExport } from "../../src/workers/export/frozen";

test("SM-18 · lembrar a entrada do soprano no contralto não cria notas nem compacta pausas com texto",async()=>{
  const p=createScore("Chamada",["soprano","contralto"],8);
  const [s,a]=p.score.parts;
  const target=s!.measures[3]!.voices[1]!;
  writeAt(target,[1,2],[1,4],65);
  const source=target.events.find(e=>e.kind==="note")!;
  Object.assign(source,{lyrics:["","Sa-"]});
  const original=structuredClone(p.score);
  const notes=midiBytes(p);
  const guide={staffId:s!.id,voice:2,verse:2};
  applyOverride(p,a!.id,{multiRest:true,...{lyricGuides:[guide]}});
  const read=(obj:typeof p)=>proof(obj,a!.id).flat().flatMap(row=>row.staves[0]!.measures);
  expect(read(p).map(m=>m.id)).toEqual([0,3,4].map(i=>a!.measures[i]!.id));
  expect(await readProject(await writeProject(p))).toEqual({status:"ok",project:p});
  expect(midiBytes(p)).toEqual(notes);
  expect(p.score).toEqual(original);
  const part=parseProject(partView(p,a!.id));
  expect(part.score.parts).toEqual([a]);
  expect(JSON.stringify(part)).not.toContain("lyricGuides");
  const request=freezeExport(p,{format:"pdf",partId:a!.id});
  if(source.kind==="note") delete source.lyrics;
  expect(read(p)).toHaveLength(1);
  expect(read(request.project)).toHaveLength(3);
});

test("SM-18 · referências são escolhas de uma parte, com pauta válida, voz de 1 a 8 e estrofe de 1 a 16",()=>{
  const p=createScore("Partes",["soprano","contralto"],2);
  const [s,a]=p.score.parts;
  const g={staffId:s!.id,voice:1,verse:2};
  const edit=(options:object)=>parseProject({...p,layouts:{...p.layouts,overrides:[options]}});
  expect(edit({partId:a!.id,lyricGuides:[g]}).score).toEqual(p.score);
  expect(()=>edit({lyricGuides:[g]})).toThrow();
  expect(()=>edit({partId:a!.id,lyricGuides:[g,g]})).toThrow();
  for(const bad of [{staffId:"ausente"},{voice:0},{voice:9},{verse:0},{verse:17}])
    expect(()=>edit({partId:a!.id,lyricGuides:[{...g,...bad}]})).toThrow();
});
