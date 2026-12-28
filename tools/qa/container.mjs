import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseProject, readProject } from "./src/core/archive.ts";
import { profile } from "./src/core/instruments/profile.ts";
import { serverRenderers } from "./src/api/jobs/render.ts";
import { printRevision } from "./src/api/jobs/press.ts";
import { PDFDocument } from "pdf-lib";

assert.ok(process.getuid() > 0, "O processo precisa rodar sem privilégios.");
const server = spawn(process.execPath, ["--import","tsx","src/api/server.ts"], {
  env: { ...process.env, PORT:"8080", GOOGLE_CLOUD_PROJECT:"demo-solano", ALLOWED_ORIGINS:"https://editor.invalid" },
  stdio: "inherit",
});
const origin = "http://127.0.0.1:8080";
try {
  let ready = false;
  for (let i=0; i<80 && server.exitCode === null; i++) {
    const response = await fetch(origin+"/healthz").catch(()=>null);
    if (response?.ok && (await response.json()).ok) { ready = true; break; }
    await delay(250);
  }
  assert.ok(ready, "Servidor da imagem indisponível.");
  assert.equal((await fetch(origin+"/scores")).status,401);
  assert.equal((await fetch(origin+"/scores",{headers:{Origin:"https://outra.invalid"}})).status,403);
  console.log("SM_IMAGEM servidor responde, exige login e rejeita origem desconhecida");
} finally {
  server.kill("SIGTERM");
}
const p = parseProject({
  score: { id:"obra", title:"Conferência da imagem", revision:1, parts:[{
    id:"flauta", instrumentId:"flute", measures:[{ id:"barra", meter:[4,4], voices:[{
      id:"voz", events:[{ id:"nota", kind:"note", start:[0,1], duration:[1,1], midi:60 }],
    }]}],
  }]},
  instruments:[profile("flute")], layouts:{view:"concert",breaks:["barra"],bpm:120},
});
const signal=AbortSignal.timeout(90000);
const html=await readFile("./build/press/index.html","utf8");
assert.ok(html.includes('id="licencas"') && html.includes("GNU LESSER GENERAL PUBLIC LICENSE"));
for (const [format,render] of Object.entries({...serverRenderers,pdf:printRevision})) {
  const request={scoreId:"obra",revisionId:1,operationId:"prova-"+format,format,parts:[],
    options:format==="mp3"?{allowSubstitutes:true}:{}};
  const result=await render(p,request,signal);
  assert.ok(result.bytes.length>50);
  const bytes=Buffer.from(result.bytes);
  if(format==="pdf")assert.equal((await PDFDocument.load(bytes)).getPageCount(),1);
  else if(format==="solano")assert.equal((await readProject(bytes)).status,"ok");
  else if(format==="midi")assert.equal(bytes.toString("ascii",0,4),"MThd");
  else if(format==="musicxml")assert.ok(bytes.toString().includes("<score-partwise"));
  else if(format==="mxl")assert.equal(bytes.toString("ascii",0,2),"PK");
  else if(format==="mp3")assert.equal(bytes[0],255);
  console.log("SM_IMAGEM", format, result.bytes.length, "bytes");
}
