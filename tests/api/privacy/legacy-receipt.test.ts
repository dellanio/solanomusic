import { createHash } from "node:crypto";
import { strToU8, unzipSync, zipSync } from "fflate";
import { expect, test, vi } from "vitest";
import { pathOf } from "../../../src/api/scores";
import { writeProject } from "../../../src/core/archive";
import { other, owner, path, setup } from "./fixture";

const root = pathOf(owner, "pauta");
const index = (n: number) => root + "/revisions/" + n;
const chunk = (n: number) => index(n) + "/solanoChunks/0";
const operation = (id: string) => root + "/operations/o_" + id;
const hash = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");

async function prepare() {
  const env = await setup();
  const { rows, project, save } = env;
  await save(0);
  project.layouts.composer = "Crédito da segunda revisão";
  await save(1);
  const record = rows.get(index(2)) as Record<string, unknown>;
  delete record.archiveSha256;
  delete record.structureHash;
  const receipt = rows.get(operation("r2")) as Record<string, unknown>;
  return { ...env, record, receipt };
}

test("SM-27 · o recibo detecta a troca de dois arquivos válidos na operação indicada",async()=>{
  const { scores, rows, call, project } = await prepare();
  const find = scores.db.findOperation = vi.fn(async () => "r2");
  expect((await call(path)).data.project).toEqual(project);
  expect(find).not.toHaveBeenCalled();
  rows.set(chunk(2), rows.get(chunk(1)));
  const before = structuredClone(rows);
  for (const [url, body] of [
    [path, undefined],
    [path+"/revisions/2", undefined],
    [path+"/restore", { base: 2, from: 2, operationId: "restaurar" }],
    ["/exports", { scoreId:"pauta", revisionId: 2, format:"solano", operationId:"baixar" }],
  ] as const) {
    const result=await call(url,body);
    expect(result.status).toBe(500);
    expect(result.data).toEqual({code:"revision_damaged",revision:2,error:expect.stringMatching(/revisão/i)});
  }
  expect((await call(path,undefined,other)).status).toBe(404);
  expect((await call(path+"/revisions/1")).status).toBe(200);
  expect(rows).toEqual(before);
  expect((await call(path+"/restore",{base:2,from:1,operationId:"recuperar"})).data.revision).toBe(3);
});

test.each([{revision:1},{updated:0},{digest:"inválido"},{restoredFrom:1}])(
  "SM-24 · dados divergentes no recibo da revisão antiga impedem leitura (%j)",async change=>{
    const { receipt, call }=await prepare();
    Object.assign(receipt,change);
    expect((await call(path)).data).toMatchObject({code:"revision_damaged",revision:2});
  });

test("SM-24 · uma operação indicada sem recibo não vira gravação sem vínculo",async()=>{
  const { rows, record, call, scores }=await prepare();
  rows.delete(operation("r2"));
  expect((await call(path)).data).toMatchObject({code:"revision_damaged",revision:2});
  delete record.operationId;
  scores.db.findOperation=async()=>undefined;
  expect((await call(path)).status).toBe(200);
});

test("SM-24 · a ordem original dos campos do projeto é independente do leitor atual",async()=>{
  const { rows, call, project, receipt }=await prepare();
  const files=unzipSync(await writeProject(project));
  const layouts={breaks:[],view:project.layouts.view,composer:project.layouts.composer};
  const bytes=files["layouts.json"]=strToU8(JSON.stringify(layouts));
  const manifest=JSON.parse(new TextDecoder().decode(files["manifest.json"]!));
  manifest.files["layouts.json"]={size:bytes.length,sha256:hash(bytes)};
  files["manifest.json"]=strToU8(JSON.stringify(manifest));
  const archive=zipSync(files,{level:0});
  rows.set(chunk(2),{bytes:archive});
  const source={score:JSON.parse(new TextDecoder().decode(files["score.json"]!)),
    instruments:JSON.parse(new TextDecoder().decode(files["instruments.json"]!)),layouts};
  receipt.digest=hash(JSON.stringify([1,source]));
  expect((await call(path)).data.project).toEqual({...project,layouts});
  receipt.digest="0".repeat(64);
  expect((await call(path)).data).toMatchObject({code:"revision_damaged"});
});

test("SM-27 · uma restauração antiga confirma a origem, mesmo após remoção da fonte",async()=>{
  const { rows, call, project }=await prepare();
  await call(path+"/restore",{base:2,from:2,operationId:"repor"});
  const record=rows.get(index(3)) as Record<string,unknown>;
  delete record.archiveSha256;
  rows.delete(index(2));
  rows.delete(chunk(2));
  rows.delete(operation("r2"));
  expect((await call(path)).data.project).toEqual(project);
  record.restoredFrom=1;
  expect((await call(path)).data).toMatchObject({code:"revision_damaged",revision:3});
});

test("SM-33 · uma gravação do Drive sem resumo do arquivo confere o conteúdo da operação",async()=>{
  const { rows, call, project }=await prepare();
  project.layouts.composer="Crédito do Drive";
  await call(path+"/revisions",{base:2,project,operationId:"drive",origin:"drive"});
  const record=rows.get(index(3)) as Record<string,unknown>;
  delete record.archiveSha256;
  expect((await call(path)).data.project).toEqual(project);
  rows.set(chunk(3),rows.get(chunk(2)));
  expect((await call(path)).data).toMatchObject({code:"revision_damaged",revision:3});
});

test("SM-23 · identidades com o mesmo ID de obra, operação e título não compartilham recibos",async()=>{
  const { rows, project, call, save }=await prepare();
  await save(0,other);
  project.layouts.composer="Crédito diferente";
  await save(1,other);
  const foreign=pathOf(other,"pauta")+"/revisions/2";
  delete (rows.get(foreign) as Record<string,unknown>).archiveSha256;
  rows.set(chunk(2),rows.get(foreign+"/solanoChunks/0"));
  expect((await call(path)).data).toMatchObject({code:"revision_damaged",revision:2});
  expect((await call(path,undefined,other)).data.project).toEqual(project);
});

test.each(["updated","operationId","title","restoredFrom"])(
  "SM-27 · o índice não pode mudar %s durante a leitura",async field=>{
    const { scores, call, record }=await prepare();
    const read=scores.db.read;
    scores.db.read=async key=>{
      if(key===chunk(2)) record[field]=({updated:1,operationId:"troca",title:"Troca",restoredFrom:1} as Record<string,unknown>)[field];
      return read(key);
    };
    expect((await call(path)).data).toMatchObject({code:"revision_damaged",revision:2});
  });

test("SM-60 · a primeira revisão sem operação admite consulta por número no caminho do titular",async()=>{
  const { rows, scores, call }=await prepare();
  const first=rows.get(index(1)) as Record<string,unknown>;
  delete first.archiveSha256;
  delete first.operationId;
  const find = scores.db.findOperation=vi.fn(async () => "r1");
  expect((await call(path+"/revisions/1",undefined,other)).status).toBe(404);
  expect(find).not.toHaveBeenCalled();
  expect((await call(path+"/revisions/1")).status).toBe(200);
  expect(find).toHaveBeenCalledWith(root+"/operations",1);
  rows.set(chunk(1),rows.get(chunk(2)));
  expect((await call(path+"/revisions/1")).data).toMatchObject({code:"revision_damaged",revision:1});
});

test("SM-27 · antes de haver vínculo, uma restauração não indicava sequer a origem",async()=>{
  const { rows, call, scores }=await prepare();
  const reply=await call(path+"/restore",{base:2,from:1,operationId:"antiga"});
  expect(reply.status).toBe(200);
  const record=rows.get(index(3)) as Record<string,unknown>;
  delete record.archiveSha256;
  delete record.structureHash;
  delete record.operationId;
  delete record.restoredFrom;
  delete (rows.get(operation("antiga")) as Record<string,unknown>).restoredFrom;
  rows.delete(index(1));
  rows.delete(chunk(1));
  const find=scores.db.findOperation=vi.fn(async () => "antiga");
  expect((await call(path)).status).toBe(200);
  expect(find).not.toHaveBeenCalled();
});

test("SM-60 · uma falha de acesso a recibos não marca dano nem afeta a leitura com resumo",async()=>{
  const { rows, scores }=await prepare();
  const first=rows.get(index(1)) as Record<string,unknown>;
  delete first.operationId;
  scores.db.findOperation=async()=>{throw new Error("Indisponível");};
  await expect(scores.load(owner,"pauta",1)).resolves.toMatchObject({revision:1});
  delete first.archiveSha256;
  await expect(scores.load(owner,"pauta",1)).rejects.toThrow("Indisponível");
});
