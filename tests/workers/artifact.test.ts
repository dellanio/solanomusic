import {test,expect} from "vitest";
import {unzipSync} from "fflate";
import {createScore,demo,writeAt} from "../../src/web/music";
import {readProject} from "../../src/core/archive";
import {readXml} from "../../src/workers/import/xml";

const api=import.meta.glob<Record<string, any>>("../../src/workers/export/artifact.ts",{eager:true})["../../src/workers/export/artifact.ts"];
test("SM-56 arquivos retomáveis levam título, escopo e revisão congelada",async()=>{
  const p=createScore("Trio / aula",["flute","clarinet","piano"],4);
  p.score.revision=18;
  const snapshot=api?.freezeExport(p,{format:"solano"});
  p.score.title="Mudança";
  p.score.revision=19;
  const file=await api?.renderArtifact(snapshot);
  expect(file?.name).toMatch(/Trio.*aula.*grade.*r18\.solano$/i);
  expect(file.name).not.toContain("/");
  expect(file.mime).toBe("application/octet-stream");
  const data=await readProject(file.bytes);
  expect(data.status==="ok"&&data.project.score.title).toBe("Trio / aula");
});

test("SM-56 as saídas de parte usam o mesmo ataque e avisam antes de síntese aproximada",async()=>{
  const p=createScore("Dueto",["flute","clarinet"],4);
  const part=p.score.parts[1]!;
  writeAt(part.measures[0]!.voices[0]!,[0,1],[1,4],60);
  const make=(format:string)=>api?.freezeExport(p,{format,partId:part.id});
  const xml=await api?.renderArtifact(make("mxl"));
  expect(xml?.name).toMatch(/Clarinete.*r0\.mxl/i);
  const doc=readXml(xml.bytes);
  expect(doc.project.score.parts).toHaveLength(1);
  expect(doc.project.score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({midi:60});
  const midi=await api?.renderArtifact(make("midi"));
  expect(midi?.mime).toBe("audio/midi");
  expect(new DataView(midi.bytes.buffer).getUint16(10)).toBe(2);
  expect(()=>make("mp3")).toThrow(/timbre|síntese/i);
});

test("SM-49 uma folha gera um XML por exercício com nomes distintos",async()=>{
  const p=demo();
  const file=await api?.renderArtifact(api?.freezeExport(p,{format:"musicxml"}));
  expect(file?.mime).toBe("application/zip");
  const files=Object.entries(unzipSync(file.bytes));
  expect(files).toHaveLength(3);
  for (const [,bytes] of files) expect(readXml(bytes).report.result.measures).toBe(4);
});
