import { exercises } from "../../core/exercises";
import { zipSync } from "fflate";
import { artifact, type Artifact, type Frozen } from "../../workers/export/frozen";
import { collectProof } from "./proof";
import FileWorker from "./file.worker?worker&inline";
import PdfWorker from "./pdf.worker?worker&inline";
import type { PdfRequest } from "./pdf.worker";

type Reply<T>={ok:true;value:T}|{ok:false;error:string};

function processFile<T>(worker:Worker,request:PdfRequest|Frozen,signal:AbortSignal) {
  return new Promise<T>((resolve,reject)=>{
    const end=()=>{
      window.clearTimeout(timer);
      signal.removeEventListener("abort",cancel);
      worker.terminate();
    };
    const cancel=()=>{end();reject(signal.reason);};
    const fail=()=>{end();reject(new Error("Falha ao gerar o arquivo neste navegador."));};
    const timer=window.setTimeout(()=>{
      end();
      reject(new Error("O processamento excedeu três minutos. Tente um trecho menor."));
    },180000);
    if (signal.aborted) return cancel();
    signal.addEventListener("abort",cancel,{once:true});
    worker.onerror=e=>{e.preventDefault();fail();};
    worker.onmessageerror=fail;
    worker.onmessage=(e:MessageEvent<Reply<T>>)=>{
      end();
      if (e.data.ok) resolve(e.data.value);
      else reject(new Error(e.data.error));
    };
    try { worker.postMessage(request); }
    catch (e) { end();reject(e); }
  });
}

async function printVersion(f:Frozen,signal:AbortSignal) {
  const pages=await collectProof(f.project,f.options.partId,signal);
  const pdf=await processFile<Uint8Array>(new PdfWorker({name:"Impressão da partitura"}),
    {title:f.project.score.title,pages},signal);
  return artifact(f,pdf);
}

/** A resposta deve corresponder à revisão e às opções que o músico conferiu. */
export function verifyLocal(frozen:Frozen,file:Artifact) {
  const {format,allParts,midiGroups}=frozen.options;
  const bundle=(format==="pdf" && allParts) || (format==="midi" && midiGroups) ||
    ((format==="musicxml" || format==="mxl") && exercises(frozen.project).length>1);
  const expected=artifact(frozen,file?.bytes,[],bundle);
  if (!(file?.bytes instanceof Uint8Array) || !file.bytes.byteLength || file.name!==expected.name ||
      file.mime!==expected.mime || file.scoreId!==expected.scoreId || file.revision!==expected.revision ||
      file.requestId!==expected.requestId || !Array.isArray(file.warnings) ||
      !file.warnings.every(value=>typeof value==="string"))
    throw new Error("O arquivo está incompleto ou não corresponde ao pedido. Confira o arquivo novamente.");
  return file;
}

export async function produce(f:Frozen,signal:AbortSignal,stage:(step:string)=>void,ids?:string[]):Promise<Artifact> {
  const file=await renderLocal(f,signal,stage,ids);
  signal.throwIfAborted();
  return verifyLocal(f,file);
}

async function renderLocal(f:Frozen,signal:AbortSignal,stage:(step:string)=>void,ids?:string[]):Promise<Artifact> {
  signal.throwIfAborted();
  if (f.options.format!=="pdf") {
    stage(f.options.format==="mp3"?"Gerando áudio":"Gerando arquivo");
    return processFile<Artifact>(new FileWorker({name:"Exportação da partitura"}),f,signal);
  }
  if (!f.options.allParts) {
    stage("Gerando PDF");
    return printVersion(f,signal);
  }
  const entries:Record<string,Uint8Array>={};
  const parts=f.project.score.parts.filter(part=>!ids?.length || ids.includes(part.id));
  for (const [i,part] of parts.entries()) {
    stage("Parte "+(i+1)+" de "+parts.length);
    const result=await printVersion({...f,options:{format:"pdf",partId:part.id}},signal);
    entries[result.name]=result.bytes;
  }
  signal.throwIfAborted();
  return artifact(f,zipSync(entries,{mtime:new Date(2000,0,1),level:0}),[],true);
}

export function downloadFile(file:Artifact) {
  const link=document.createElement("a");
  link.href=URL.createObjectURL(new Blob([new Uint8Array(file.bytes)],{type:file.mime}));
  link.download=file.name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
