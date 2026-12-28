import { zipSync } from "fflate";
import { writeProject, type Project } from "../../core/archive";
import { exercises, isolateExercise } from "../../core/exercises";
import { midiOutput } from "./midi";
import { playbackRoute } from "../../core/play/route";
import { playbackWarnings } from "../../core/play/indications";
import { resolveMix, type PlaybackOptions } from "../../core/play/mix";
import { partView } from "../../layout/part";
import { renderMp3 } from "../audio/encode";
import { audioTracks } from "../audio/tracks";
import { writeXml, writeXmlBlocks } from "./xml";

import { artifact, type Artifact, type Frozen } from "./frozen";
export * from "./frozen";

function splitExercises(p: Project):Project[] {
  const list=exercises(p);
  if (list.length>128) throw new Error("Divida a folha em até 128 exercícios por envio.");
  return list.map((_,i)=>isolateExercise(p,i));
}

export function soundNotes(p:Project,options:PlaybackOptions,mp3=false) {
  const tracks=resolveMix(p,options.mix,options.scope,options.parts);
  const bars=playbackRoute(p,options.startMeasure??0,Boolean(options.linear),options.endMeasure);
  const warnings=playbackWarnings(p,bars,tracks.map(item=>item.partId));
  if (mp3) {
    const report = audioTracks(p, options, bars, tracks);
    const clicks = [
      options.mp3Clicks?.countIn && "contagem inicial",
      options.mp3Clicks?.metronome && "metrônomo",
    ].filter(Boolean).join(" e ");
    const choice = clicks ? " Inclui " + clicks + "." : "";
    warnings.unshift("Síntese aproximada, 44,1 kHz, estéreo, 192 kbit/s." + choice, ...report.warnings);
  }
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
    case "midi": {
      const file=midiOutput(p,options,f.revision,o.midiGroups);
      return artifact(f,file.bytes,[...file.warnings,...soundNotes(p,options)],file.mime==="application/zip");
    }
    case "mp3": {
      if (!o.allowSubstitutes) throw new Error("Confirme a síntese aproximada.");
      if (o.mp3Clicks) options.mp3Clicks=o.mp3Clicks;
      return artifact(f,renderMp3(p,options),soundNotes(p,options,true));
    }
    case "musicxml":
    case "mxl": {
      const current=o.partId?partView(p,o.partId):p;
      if (exercises(current).length<2) {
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
