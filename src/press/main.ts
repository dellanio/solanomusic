import { produce } from "../web/export/deliver";
import type { Frozen } from "../workers/export/frozen";
import "../web/app.css";

type Command={frozen:Frozen; ids:string[]};
async function print({frozen,ids}:Command) {
  if (frozen.options.format!=="pdf") throw new Error("A prova exige um pedido de PDF.");
  const file=await produce(frozen,new AbortController().signal,()=>{},ids);
  if (!file.bytes.length || file.bytes.byteLength>8*1024*1024) {
    throw new Error("Divida as partes em pacotes menores.");
  }
  let binary="";
  for(let i=0;i<file.bytes.length;i+=8192) binary+=String.fromCharCode(...file.bytes.subarray(i,i+8192));
  return {content:btoa(binary),name:file.name,mime:file.mime,warnings:file.warnings};
}

// Somente o artefato interno do processador contém esta entrada. O editor web não a publica.
declare global {interface Window {solanoPrint:typeof print}}
window.solanoPrint=print;
