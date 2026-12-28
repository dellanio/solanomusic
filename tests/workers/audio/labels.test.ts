import { expect, test } from "vitest";
import { freezeExport, renderArtifact } from "../../../src/workers/export/artifact";
import { createScore, writeAt } from "../../../src/web/music";

test("SM-41 SM-55 a entrega informa a expressão realmente aplicada no trecho e na mistura",async()=>{
  const p=createScore("Avisos",["clarinet","flute"],2);
  const [a,b]=p.score.parts;
  for (const part of p.score.parts) for (const bar of part.measures)
    writeAt(bar.voices[0]!,[0,1],[1,4],60);
  Object.assign(a!.measures[0]!.voices[0]!.events[0]!,{marks:["fermata"]});
  Object.assign(a!.measures[1]!.voices[0]!.events[0]!,{marks:["trill"]});
  Object.assign(b!.measures[0]!.voices[0]!.events[0]!,{grace:[62]});
  const midi=await renderArtifact(freezeExport(p,{format:"midi",partId:a!.id,endMeasure:0}));
  expect(midi.warnings.join(" ")).toMatch(/fermata/);
  expect(midi.warnings.join(" ")).not.toMatch(/trinado|ornamento/);
  const mp3=await renderArtifact(freezeExport(p,{format:"mp3",allowSubstitutes:true,scope:"current",
    mix:{[b!.id]:{solo:true}}}));
  expect(mp3.warnings.join(" ")).toMatch(/ornamentos/);
  expect(mp3.warnings.join(" ")).not.toMatch(/trinado|fermata/);
});
