import { zipSync } from "fflate";
import { parseProject, writeProject, type Project } from "../../core/archive";
import { mapStaffs } from "../../core/model";
import { midiBytes } from "../../core/play/midi";
import type { Mix, PlaybackOptions } from "../../core/play/mix";
import { resolveMix } from "../../core/play/mix";
import { partView } from "../../layout/part";
import { renderMp3 } from "../audio/encode";
import { writeXml, writeXmlBlocks } from "./xml";

export const mediaTypes = {
  solano:["application/octet-stream","solano"],
  midi:["audio/midi","mid"],
  mp3:["audio/mpeg","mp3"],
  musicxml:["application/vnd.recordare.musicxml+xml","musicxml"],
  mxl:["application/vnd.recordare.musicxml","mxl"],
  pdf:["application/pdf","pdf"],
  zip:["application/zip","zip"],
} as const;

export type Format = Exclude<keyof typeof mediaTypes,"zip">;
export type OutputOptions = {
  format:Format;
  partId?:string;
  allParts?:boolean;
  allowSubstitutes?:boolean;
  scope?:"full"|"current";
  mix?:Mix;
  linear?:boolean;
  startMeasure?:number;
  endMeasure?:number;
};
export type Frozen = {
  project:Project; options:OutputOptions; revision:number; requestId:string;
};
export type Artifact = {
  name:string; mime:string; bytes:Uint8Array; warnings:string[];
  revision:number; requestId:string; scoreId:string;
};

function safeName(s:string) {
  return s.normalize("NFC").replace(/[^\p{L}\p{M}\p{N} _♭♯-]/gu,"").replace(/\s+/g," ").trim().slice(0,80) || "Partitura";
}
export function freezeExport(p:Project,options:OutputOptions,revision=p.score.revision,requestId:string=crypto.randomUUID()):Frozen {
  if (!Number.isSafeInteger(revision) || revision<0) throw new Error("Revisão inválida.");
  const project=parseProject(p);
  if (options.partId && !project.score.parts.some(part=>part.id===options.partId))
    throw new Error("A parte não faz parte desta revisão.");
  if (options.format==="solano" && options.partId) throw new Error("O arquivo nativo conserva a grade inteira.");
  if (options.format==="mp3") {
    if (!options.allowSubstitutes) throw new Error("Confirme o uso de timbres de síntese aproximada.");
    const tracks=resolveMix(project,options.mix,options.scope).filter(t=>!options.partId||options.partId===t.partId);
    if (!tracks.length) throw new Error("Não há parte audível na mistura escolhida.");
    const missing=tracks.find(t=>project.instruments.find(i=>i.id===t.instrument)?.sound==="none");
    if (missing) throw new Error(missing.name+" está sem timbre. Escolha um substituto ou silencie a parte na mistura atual.");
  }
  return {project,options:structuredClone(options),revision,requestId};
}

export function artifact(f:Frozen,bytes:Uint8Array,warnings:string[]=[],zip=false):Artifact {
  const {project:p,options,revision,requestId}=f;
  const index=p.score.parts.findIndex(part=>part.id===options.partId);
  const part=p.score.parts[index];
  const name=part?p.instruments.find(i=>i.id===part.instrumentId)!.name:"";
  const scope=part ? String(index+1).padStart(2,"0")+" "+safeName(name) : options.allParts?"partes":"grade";
  const [mime,ext]=mediaTypes[zip?"zip":options.format];
  return {
    revision,requestId,scoreId:p.score.id,mime,bytes,warnings,
    name:safeName(p.score.title)+" · "+scope+" · r"+revision+"."+ext,
  };
}

function splitExercises(p: Project):Project[] {
  const bars=p.score.parts[0]!.measures;
  const starts=bars.flatMap((bar,i)=>!i || p.layouts.breaks.includes(bar.id)?[i]:[]);
  if (starts.length>128) throw new Error("Divida a folha em até 128 exercícios por envio.");
  return starts.map((start,i)=>{
    const parts=mapStaffs(p.score,staff=>{
      const first = {...staff.measures[start]!};
      for (let j=start-1;j>=0 && (!first.clef || !first.key);j--) {
        const earlier=staff.measures[j]!;
        if (!first.clef && earlier.clef) first.clef=earlier.clef;
        if (!first.key && earlier.key) first.key=earlier.key;
      }
      return [first,...staff.measures.slice(start+1,starts[i+1]??bars.length)];
    });
    const layouts={...p.layouts,breaks:[parts[0]!.measures[0]!.id]};
    delete layouts.overrides;
    return {score:{...p.score,parts},instruments:p.instruments,layouts};
  });
}

export async function renderArtifact(f:Frozen): Promise<Artifact> {
  const {options:o,project:p}=f;
  const options:PlaybackOptions = {};
  if (o.linear) options.linear=true;
  if (o.startMeasure!==undefined) options.startMeasure=o.startMeasure;
  if (o.endMeasure!==undefined) options.endMeasure=o.endMeasure;
  if (o.partId) options.parts=[o.partId];
  if (o.scope==="current") {
    options.scope="current";
    if (o.mix) options.mix=o.mix;
  }
  switch (o.format) {
    case "solano":return artifact(f,await writeProject(p));
    case "midi":return artifact(f,midiBytes(p,options));
    case "mp3": {
      if (!o.allowSubstitutes) throw new Error("Confirme a síntese aproximada.");
      return artifact(f,renderMp3(p,options),["Síntese aproximada, 44,1 kHz, estéreo, 192 kbit/s."]);
    }
    case "musicxml":
    case "mxl": {
      const current=o.partId?partView(p,o.partId):p;
      if (current.layouts.breaks.length<2) {
        const {bytes,warnings}=writeXml(current,o.format);
        return artifact(f,bytes,warnings);
      }
      const output=writeXmlBlocks(splitExercises(current),o.format);
      const bytes=zipSync(Object.fromEntries(output.map(item=>[item.name,item.bytes])),{
        mtime:new Date(2000,0,1),level:o.format==="mxl"?0:6,
      });
      const messages=new Set(output.flatMap(item=>item.warnings));
      messages.add("Um arquivo por exercício. Confira a diagramação ao reabrir.");
      return artifact(f,bytes,[...messages],true);
    }
    case "pdf": throw new Error("Prepare a prova de impressão antes de produzir o PDF.");
  }
}
