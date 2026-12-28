import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { unzipSync } from "fflate";
import { expect, test } from "vitest";
import { printRevision } from "../../src/api/jobs/press";
import { parseProject } from "../../src/core/archive";
import { createScore, writeAt } from "../../src/web/music";

const python=resolve(".venv",process.platform==="win32" ? "Scripts/python.exe" : "bin/python");
function inspect(bytes:Uint8Array) {
  // Recebe o PDF gerado em memória. O intérprete de tools/orca_setup.py
  // já fornece o mesmo leitor empregado na inspeção vetorial da entrega.
  const program=[
    "import json, sys, pymupdf",
    "doc = pymupdf.open(stream=sys.stdin.buffer.read(), filetype='pdf')",
    "print(json.dumps({'text':' '.join(page.get_text() for page in doc),",
    "'meta':[doc.metadata,doc.get_xml_metadata(),doc.embfile_names()]}))",
  ].join("\n");
  const output=execFileSync(python,["-I","-c",program],{input:bytes,encoding:"utf8",timeout:15000});
  return JSON.parse(output) as {text:string;meta:unknown};
}

test.skipIf(!process.env.CI && !existsSync(python))("SM-36 · o PDF de cada parte mostra apenas seus músicos e não os expõe nos metadados",async()=>{
  const p=createScore("Distribuição de leitura",["flute","clarinet","piano"],2);
  const a={id:"funcao-A17",name:"Naipe A17"};
  const b={id:"funcao-B23",name:"Naipe B23"};
  const unused={id:"funcao-Z41",name:"Naipe Z41"};
  p.score.players=[a,b,unused];
  for (const [partIndex,barIndex,player] of [[0,0,a],[1,0,b],[1,1,a]] as const) {
    const bar=p.score.parts[partIndex]!.measures[barIndex]!;
    bar.players=[{playerId:player.id,from:[0,1],to:[1,1]}];
    writeAt(bar.voices[0]!,[0,1],[1,4],60);
  }
  const order=p.score.parts.map(part=>part.id);
  const file=await printRevision(parseProject(p),{
    scoreId:p.score.id,revisionId:18,operationId:crypto.randomUUID(),format:"pdf",parts:order,options:{view:"written"},
  },new AbortController().signal);
  expect(file.mime).toBe("application/zip");
  const files=unzipSync(file.bytes);
  const names=Object.keys(files).sort();
  expect(names).toHaveLength(order.length);
  for (const [index,name] of names.entries()) {
    const data=inspect(files[name]!);
    const info=JSON.stringify([name,file.name,file.warnings,data.meta]);
    const text=data.text.replace(/\s/g,"");
    expect(text).toContain("Distribuiçãodeleitura");
    for (const player of p.score.players) {
      expect(info).not.toContain(player.id);
      expect(info).not.toContain(player.name);
      expect(text).not.toContain(player.id);
      const visible=index===0 ? player===a : index===1 && player!==unused;
      expect(text.includes(player.name.replace(/\s/g,"")),name+" · "+player.name).toBe(visible);
    }
    if (index===1) expect(text.toLocaleLowerCase("pt-BR")).toContain("trocarpara");
  }
},100000);
