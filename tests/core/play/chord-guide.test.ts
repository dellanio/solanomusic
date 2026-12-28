import { expect, test } from "vitest";
import { midiBytes } from "../../../src/core/play/midi";
import { prepareStudy } from "../../../src/core/play/study";
import { renderMp3 } from "../../../src/workers/audio/encode";
import { createScore, writeAt } from "../../../src/web/music";

function sample(...labels:string[]) {
  const p = createScore("Grafias de controle", labels.map(()=>"flute"), 1);
  p.score.parts.forEach((part,i)=>{
    const bar = part.measures[0]!;
    bar.meter = [5,8];
    bar.groups = [2,3];
    for (const v of bar.voices) v.events[0]!.duration = bar.meter;
    const voice = bar.voices[0]!;
    const id = writeAt(voice,[1,4],[3,8],72+i);
    Object.assign(voice.events.find(e=>e.id===id)!,{ chord:labels[i] });
  });
  return p;
}

test.each([
  { symbols:["RÉ/FÁ♯","D/F#","Re\u0301 / Fa\u0301 sustenido"], expected:[42,50,57] },
  { symbols:["D♮7M/F♯","Rémaj7/Sol♭"], expected:[42,50,57,61] },
  { symbols:["Mi/Sol","E/G"], expected:[43,52,56,59] },
  { symbols:["Dó𝄪 menor", "Dm"], expected:[50,53,57] },
  { symbols:["C♭7/Si","B7"], expected:[59,63,66,69] },
])("SM-19 · um guia por ataque com grafias equivalentes de $symbols", ({symbols,expected})=>{
  const p = sample(...symbols);
  const plain = prepareStudy(p,{});
  expect(plain.notes).toHaveLength(symbols.length);
  const planned = prepareStudy(p,{ guide:true });
  expect(planned.notes.filter(n=>n.partId!=="#guia")).toEqual(plain.notes);
  const guide = planned.notes.filter(n=>n.partId==="#guia");
  expect(guide.map(n=>n.midi)).toEqual(expected);
  expect(guide.every(n=>n.start===plain.notes[0]!.start && n.end===plain.notes[0]!.end)).toBe(true);
});

test("SM-19 · baixos e qualidades diferentes conflitam, extensões sem realização nunca viram tríades",()=>{
  for (const other of ["D/A","Dm/F#","D7/F#"]) {
    expect(()=>prepareStudy(sample("Ré/Fá♯",other),{ guide:true })).toThrow(/simultâneas diferentes/i);
  }
  for (const symbol of ["C13", "Réadd9/Fá♯", "Ré/entrada", "Sol7(♭9,#11)", "C##/E♮#"]) {
    const p = sample(symbol);
    expect(()=>prepareStudy(p,{ guide:true })).toThrow(/cifra sem guia/i);
    expect(prepareStudy(p,{}).notes).toHaveLength(1);
  }
});

test("SM-19 · ativar o baixo guia não grava ataques no MIDI nem áudio na exportação MP3",()=>{
  const p = sample("Ré7M/Fá♯","Dmaj7/F#");
  const original = structuredClone(p);
  const options = { linear:false, guide:true };
  expect(prepareStudy(p,options).notes.filter(n=>n.partId==="#guia")).toHaveLength(4);
  expect(midiBytes(p,options)).toEqual(midiBytes(p));
  const plain = renderMp3(p);
  const exported = renderMp3(p,options);
  expect(plain.length).toBeGreaterThan(10000);
  expect(Buffer.compare(exported,plain)).toBe(0);
  expect(p).toEqual(original);
});
