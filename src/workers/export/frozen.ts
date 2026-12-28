import { missingTrack } from "../audio/tracks";
import { parseProject, type Project } from "../../core/archive";
import { resolveMix, type Mix, type Mp3Clicks } from "../../core/play/mix";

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
  mp3Clicks?:Mp3Clicks;
  midiGroups?:boolean;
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
    const missing=missingTrack(project,options,tracks);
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
