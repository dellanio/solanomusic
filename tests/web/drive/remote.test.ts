import { afterEach, expect, test, vi } from "vitest";
import { DriveClient, DriveChangedError } from "../../../src/web/drive";
import { parseProject, readProject } from "../../../src/core/archive";
import fixture from "../../fixtures/ensemble.json";

const project = parseProject(fixture);
const updated = {...project, score:{...project.score,title:"Alterada"}};
const email = "teste@example.test";
const connect = async () => {
  const drive = new DriveClient("cliente", "titular", email);
  await drive.connect();
  return drive;
};
type Entry = {
  id:string; name:string; parents:string[]; appProperties: Record<string,string>;
  version:string; sha256Checksum?:string; trashed:boolean;
};

function provider() {
  const files = new Map<string, Entry>();
  const storage = new Map<string, string>();
  const writes: string[] = [];
  const options = { lost:false, quota:false, race:false, hide:false, noTag:false };
  let generated = 0;
  let pending: Entry;
  vi.stubGlobal("localStorage", {
    get length() { return storage.size; },
    key:(i:number) => [...storage.keys()][i] ?? null,
    removeItem:(key:string) => storage.delete(key),
    getItem:(key:string) => storage.get(key) ?? null,
    setItem:(key:string, value:string) => storage.set(key, value),
  });
  vi.stubGlobal("google", {accounts:{oauth2:{
    initTokenClient: ({callback}: {callback:(value:unknown)=>void}) => ({
      requestAccessToken:() => callback({access_token:"segredo",expires_in:3600,scope:"https://www.googleapis.com/auth/drive.file"}),
    }),
  }}});
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const {pathname,searchParams:q} = new URL(request.url);
    const id=pathname.split("/").pop()!;
    if(id==="about") return Response.json({user:{emailAddress:email}});
    if(id==="root") return Response.json({id:"rootID"});
    if(id==="generateIds") return Response.json({ids:["file"+ ++generated]});
    if(q.get("q")?.includes("solanoArtifact")) return Response.json({files:[]});
    if(q.get("uploadType")==="resumable") {
      pending = await request.json();
      return new Response(null, {headers:{Location:"https://www.googleapis.com/upload/drive/v3/files?upload_id=1"}});
    }
    if (request.method==="PUT") {
      const file={...pending,trashed:false,version:"1",size:String((await request.arrayBuffer()).byteLength),
        sha256Checksum:pending.appProperties.checksum!};
      files.set(file.id,file);
      return Response.json(file);
    }
    if(q.has("q")) {
      const key=q.get("q")!.match(/value='(\w+)'/)![1];
      return Response.json({files:options.hide ? [] : [...files.values()].filter(f=>f.appProperties.solanoAuto===key)});
    }
    if(request.method==="GET") {
      const f=files.get(id);
      return !f ? new Response(null,{status:404}) : Response.json(f,{
        headers:options.noTag?{}:{ETag:'"'+f.version+'"'},
      });
    }
    if (!q.has("uploadType")) {
      const folder={...await request.json(),trashed:false,capabilities:{canAddChildren:true}};
      files.set(folder.id,folder);
      return Response.json(folder);
    }
    if(options.quota) return Response.json({error:{errors:[{reason:"storageQuotaExceeded"}]}},{status:403});
    const old=files.get(id);
    if(request.method==="PATCH" && (options.race || request.headers.get("If-Match")!=='"'+old!.version+'"'))
      return new Response(null,{status:412});
    const buffer=Buffer.from(await request.arrayBuffer());
    const boundary=request.headers.get("Content-Type")!.split("boundary=")[1]!;
    const start=buffer.indexOf("\r\n\r\n")+4;
    const meta=JSON.parse(buffer.subarray(start,buffer.indexOf("\r\n",start)).toString());
    const bytes=buffer.subarray(buffer.indexOf("\r\n\r\n",start)+4,buffer.lastIndexOf("\r\n--"+boundary));
    if((await readProject(bytes)).status!=="ok") throw new Error("Partitura inválida.");
    const f={...old,...meta,trashed:false,version:String(Number(old?.version??0)+1),
      sha256Checksum:meta.appProperties.checksum,size:String(bytes.length)};
    if(!old && files.has(f.id)) return new Response(null,{status:409});
    writes.push(request.method);
    files.set(f.id,f);
    if(options.lost) throw new Error("perda de resposta");
    return Response.json(f);
  });
  return {options,files,writes,storage};
}

afterEach(()=>vi.unstubAllGlobals());

test("SM-64 · reutiliza diretórios e atualiza o mesmo arquivo sob condição de versão", async()=>{
  const {files,writes,storage}=provider();
  const drive=await connect();
  const first=await drive.autosave(project,1,"req1");
  const next=await drive.autosave(updated,2,"req2",first);
  expect(next).toMatchObject({id:first.id,version:"2",name:"Alterada.solano"});
  expect(await drive.autosave(updated,2,"req2",first)).toEqual(next);
  expect(writes).toEqual(["POST","PATCH"]);
  expect(files.size).toBe(3);
  expect(storage.size).toBe(0);
  for(const category of ["exercises","arrangements","exports"] as const) await drive.autoFolder(category);
  expect(files.size).toBe(6);
});

test("SM-64 · reabre após perda de confirmação sem depender de indexação da lista", async()=>{
  const {files,writes,storage,options}=provider();
  options.lost=true;
  const send = (drive:DriveClient)=>drive.autosave(project,1,"req1",undefined,"scores",undefined,"original",true);
  await expect(send(await connect())).rejects.toThrow(/interrompida/);
  options.hide=true;
  options.lost=false;
  expect((await send(await connect())).revision).toBe(1);
  expect(files.size).toBe(3);
  expect(writes).toEqual(["POST"]);
  expect(JSON.stringify([...storage])).not.toContain("segredo");
});

test.each(["race","noTag","external","moved","removed","changed bytes"] as const)(
  "SM-64 · mantém arquivo externo e permite criar uma cópia separada (%s)",async scenario=>{
    const {files,writes,options}=provider();
    const drive=await connect();
    const first=await drive.autosave(project,1,"req1");
    const f=files.get(first.id)!;
    if(scenario==="race" || scenario==="noTag") options[scenario]=true;
    if(scenario==="external") f.version="22";
    if(scenario==="moved") f.parents=["outra"];
    if(scenario==="removed") files.delete(first.id);
    if(scenario==="changed bytes") f.sha256Checksum="0".repeat(64);
    await expect(drive.autosave(updated,2,"req2",first)).rejects.toBeInstanceOf(DriveChangedError);
    const copy=await drive.autosave(updated,2,"req3",undefined,"scores",undefined,"copia");
    expect(copy.id).not.toBe(first.id);
    expect(writes).toEqual(["POST","POST"]);
  });

test("SM-64 · quota e pasta movida impedem confirmação", async()=>{
  const {files,writes,options}=provider();
  const drive=await connect();
  options.quota=true;
  await expect(drive.autosave(project,1,"req1")).rejects.toThrow(/sem espaço/);
  options.quota=false;
  files.get("file2")!.parents=["outra"];
  await expect(drive.autosave(project,1,"req1")).rejects.toThrow(/destino/);
  expect(writes).toEqual([]);
});

test("SM-64 · exportações automáticas respeitam a pasta da entrega e o modo manual anterior", async()=>{
  const {files}=provider();
  const drive=await connect();
  drive.autoExports=true;
  const input={scoreId:project.score.id, requestId:"pdf1", revision:1,
    name:"Partitura.pdf",mime:"application/pdf",bytes:new Uint8Array([1,2])};
  const first=await drive.saveArtifact(input);
  const folder=files.get(first.id)!.parents[0]!;
  expect(files.get(folder)!.name).toBe("Exportações");
  const previous=await drive.saveArtifact({...input,requestId:"anterior"},null,false);
  expect(files.get(previous.id)!.parents).toBeUndefined();
  const chosen=await drive.autoFolder("arrangements");
  const manual=await drive.saveArtifact({...input,requestId:"custom"},chosen);
  expect(files.get(manual.id)!.parents).toEqual([chosen.id]);
});

test("SM-64 · encerrar uma conta remove apenas as reservas daquele titular", async()=>{
  const {storage}=provider();
  const first=await connect();
  await first.autosave(project,1,"req1",undefined,"scores",undefined,"original",true);
  const old=[...storage.keys()];
  expect(old.length).toBe(3);
  expect(JSON.stringify([...storage])).not.toContain("titular");
  const second=new DriveClient("cliente","outro",email);
  await second.connect();
  await second.autosave(project,1,"req2",undefined,"scores",undefined,"original",true);
  expect(storage.size).toBe(6);
  second.disconnect();
  await new DriveClient("cliente","outro",email).eraseAutoReservations();
  expect([...storage.keys()]).toEqual(old);
});
