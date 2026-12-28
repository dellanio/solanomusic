import { zipSync } from "fflate";
import { writeProject, type Project } from "../../core/archive";
import { mapStaffs } from "../../core/model";
import { midiBytes } from "../../core/play/midi";
import { performanceBars } from "../../core/play/route";
import { playbackWarnings } from "../../core/play/indications";
import { resolveMix, type PlaybackOptions } from "../../core/play/mix";
import { partView } from "../../layout/part";
import { renderMp3 } from "../audio/encode";
import { writeXml, writeXmlBlocks } from "./xml";

import { artifact, type Artifact, type Frozen } from "./frozen";
export * from "./frozen";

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

export function soundNotes(p:Project,options:PlaybackOptions,mp3=false) {
  const tracks=resolveMix(p,options.mix,options.scope,options.parts);
  const bars=performanceBars(p.score,p.layouts.bpm??96,options.startMeasure??0,
    Boolean(options.linear),options.endMeasure,p.layouts.tempoUnit);
  const warnings=playbackWarnings(p,bars,tracks.map(item=>item.partId));
  if(mp3) warnings.unshift("Síntese aproximada, 44,1 kHz, estéreo, 192 kbit/s.");
  return warnings;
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
    case "midi":return artifact(f,midiBytes(p,options),soundNotes(p,options));
    case "mp3": {
      if (!o.allowSubstitutes) throw new Error("Confirme a síntese aproximada.");
      return artifact(f,renderMp3(p,options),soundNotes(p,options,true));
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
