import { expect, test } from "vitest";
import { readProject, writeProject, type Project } from "../../src/core/archive";
import { apply, begin, redo, undo } from "../../src/core/history";
import { setHit } from "../../src/core/instruments/kit";
import { addLyrics } from "../../src/core/lyrics";
import { addPickup } from "../../src/core/pickup";
import { midiBytes } from "../../src/core/play/midi";
import { timing } from "../../src/core/play/timeline";
import { makeTriplet } from "../../src/core/region";
import { previewRegion } from "../../src/core/selection/region";
import { pagePlan } from "../../src/layout/part";
import { byId } from "../../src/web/catalog";
import { defaults, edit, selectedPosition } from "../../src/web/edit";
import { tunePart } from "../../src/web/ensemble/formation";
import { createScore, writeAt } from "../../src/web/music";
import { renderPcm } from "../../src/workers/audio/render";
import { writeXml } from "../../src/workers/export/xml";
import { readXml } from "../../src/workers/import/xml";
import { messages } from "../core/play/sample";

async function reopen(p:Project) {
  const result=await readProject(await writeProject(p));
  if (result.status!=="ok") throw new Error("Falha ao reabrir o arquivo nativo.");
  expect(result.project).toEqual(p);
  return result.project;
}

function attacks(p:Project,linear=false) {
  return messages(midiBytes(p,{linear})).slice(1).map(track=>track
    .filter(event=>event.status>>4===9 && event.data[1]!>0).map(event=>event.data[0]));
}

const xml=(p:Project)=>new TextDecoder().decode(writeXml(p).bytes);

test("M01 e M02 · o histórico, o pacote nativo e a faixa MIDI concordam sobre o pulso da entrada",async()=>{
  const p=createScore("Pulso de entrada","flute",1);
  const voiceId=p.score.parts[0]!.measures[0]!.voices[0]!.id;
  const result=apply(begin(p.score),"inserir",{voiceId,id:"entrada",start:[1,2],duration:[1,4],midi:67});
  const previous=undo(result,"inserir");
  expect(previous.present).toEqual(p.score);
  const restored=redo(previous,"inserir");
  p.score=addPickup(restored.present,[1,16]);
  p.layouts.breaks=[p.score.parts[0]!.measures[0]!.id];
  const file=await reopen(p);
  expect(file.score.parts[0]!.measures[1]).toEqual(result.present.parts[0]!.measures[0]);
  const midi=midiBytes(file);
  const quarter=new DataView(midi.buffer,midi.byteOffset,midi.length).getUint16(12);
  const on=messages(midi)[1]!.filter(e=>e.status>>4===9);
  expect(on.map(e=>[e.tick/quarter,e.data[0]])).toEqual([[2.25,67]]);
  const score=xml(file);
  expect(score).toContain('implicit="yes"');
  expect(score).toContain("<beats>4</beats><beat-type>4</beat-type>");
});

test("M03 e M04 · ocultar na segunda voz mantém a primeira e a ligadura decide os instantes de soltura",async()=>{
  const p=createScore("Duas vozes ligadas","flute",2);
  const [a,b]=p.score.parts[0]!.measures;
  const start=writeAt(a!.voices[0]!,[3,4],[1,4],65);
  writeAt(b!.voices[0]!,[0,1],[1,4],65);
  const second=a!.voices[1]!;
  writeAt(second,[0,1],[1,4],72);
  const erased=writeAt(second,[1,2],[1,4],74);
  const execute=(event:string,command:string)=>edit(p,selectedPosition(p,event),byId.get(command)!,0,defaults);
  const first=structuredClone(a!.voices[0]!);
  execute(erased,"action-erase");
  execute(erased,"action-erase");
  expect(a!.voices[0]).toEqual(first);
  const hidden=await reopen(p);
  expect(xml(hidden)).toContain('<note print-object="no"><rest');
  execute(erased,"action-erase");
  expect(second.events.filter(e=>e.id===erased)).toEqual([
    {id:erased,kind:"rest",hidden:false,start:[1,2],duration:[1,4]},
  ]);
  for (const command of ["tie","slur"]) {
    execute(start,command);
    const file=await reopen(p);
    const midi=midiBytes(file);
    const quarter=new DataView(midi.buffer,midi.byteOffset,midi.length).getUint16(12);
    const events=messages(midi)[1]!.filter(e=>e.data[0]===65 && [8,9].includes(e.status>>4));
    expect(events.map(e=>[e.status>>4,e.tick/quarter])).toEqual(command==="tie"
      ? [[9,3],[8,5]]
      : [[9,3],[8,4],[9,4],[8,5]]);
  }
});

test("M05 e M06 · copiar entre flauta e clarinete preserva a razão 3 para 2 no XML e a quebra privada no arquivo",async()=>{
  const p=createScore("Tercina entre partes",["flute","clarinet"],2);
  const id=writeAt(p.score.parts[0]!.measures[0]!.voices[0]!,[1,4],[1,4],62);
  p.score=makeTriplet(p.score,id);
  const [source,dest]=p.score.parts;
  p.layouts.overrides=[{partId:dest!.id,pageBreaks:[dest!.measures[1]!.id]}];
  const area={staffId:source!.id,voice:0,from:{index:0,at:[1,4]},to:{index:0,at:[1,2]}} as const;
  const copy={kind:"copy",pitch:"sound",target:{staffId:dest!.id,voice:0,index:0,at:[1,4]}} as const;
  const partial={...area,to:{index:0,at:[5,12]}} as const;
  const before=structuredClone(p);
  expect(()=>previewRegion(p,partial,copy)).toThrow(/quiáltera/i);
  const detached=previewRegion(p,partial,{...copy,detachGroups:true});
  expect(detached.requiresConfirmation).toBe(true);
  expect(detached.duration).toEqual([1,6]);
  const previewNotes=detached.project.score.parts[1]!.measures[0]!.voices[0]!.events.filter(e=>e.kind==="note");
  expect(previewNotes.map(e=>[e.duration,e.tuplet??null])).toEqual([[[1,12],null],[[1,12],null]]);
  const file=await reopen(previewRegion(p,area,copy).project);
  expect(p).toEqual(before);
  expect(file.score.parts[0]).toEqual(source);
  expect(pagePlan(file,4)).toHaveLength(1);
  expect(pagePlan(file,4,dest!.id)).toHaveLength(2);
  expect(xml(file).match(/<actual-notes>3<\/actual-notes><normal-notes>2<\/normal-notes>/g)).toHaveLength(6);
  const mxl=readXml(writeXml(file,"mxl").bytes);
  expect(attacks(mxl.project)).toEqual([[62,62,62],[62,62,62]]);
});

test("M07 a M09 · dobrar a representação da corda e alternar a leitura não duplica nem transpõe o áudio",async()=>{
  const p=createScore("Três instrumentos",["guitar","clarinet","kit"],1);
  const [strings,wind,kit]=p.score.parts;
  const guitar=strings!.measures[0]!.voices[0]!;
  writeAt(guitar,[0,1],[1,4],43);
  Object.assign(guitar.events[0]!,{tab:{string:6,fret:3}});
  writeAt(wind!.measures[0]!.voices[0]!,[0,1],[1,4],60);
  const hits=kit!.measures[0]!.voices[0]!;
  for (const [index,hit] of ["closed","open"].entries()) {
    const id=writeAt(hits,index?[1,4]:[0,1],[1,4],42);
    const event=hits.events.find(e=>e.id===id)!;
    if (event.kind!=="note") throw new Error("O golpe deveria estar na pauta.");
    setHit(p.instruments[2]!,event,hit);
  }
  const before=structuredClone(p);
  expect(()=>tunePart(p,strings!.id,[64,59,55,50,45,44],0,"pitch")).toThrow(/compasso 1/i);
  expect(p).toEqual(before);
  tunePart(p,strings!.id,[64,59,55,50,45,38],0,"pitch");
  const file=await reopen(p);
  expect(attacks(file)).toEqual([[43],[60],[42,46]]);
  const written=midiBytes(file);
  file.layouts.view="concert";
  expect(midiBytes(file)).toEqual(written);
  tunePart(file,strings!.id,[64,59,55,50,45,40],0,"position");
  expect(attacks(await reopen(file))).toEqual([[45],[60],[42,46]]);
});

test("M10 · ao faltar a Coda, o planejamento, o áudio e o MIDI localizam o mesmo salto",async()=>{
  const p=createScore("Rota com Coda","flute",8);
  const bars=p.score.parts[0]!.measures;
  bars.forEach((bar,i)=>writeAt(bar.voices[0]!,[0,1],[1,4],60+i));
  bars[1]!.bar="repeatStart";
  bars[2]!.bar="repeatEnd";
  for (const [i,mark] of [[2,"volta1"],[3,"volta2"],[4,"segno"],[5,"toCoda"],[6,"ds"],[7,"coda"]] as const)
    bars[i]!.voices[0]!.events[0]!.marks=[mark];
  const file=await reopen(p);
  const sequence=[0,1,2,1,3,4,5,6,4,5,7];
  expect(timing(file).bars.map(bar=>bar.index)).toEqual(sequence);
  expect(attacks(file)).toEqual([sequence.map(i=>60+i)]);
  const rendered=renderPcm(file,{light:true});
  expect(rendered.musicSeconds).toBeCloseTo(11*4*60/96,5);
  // A amostra tem um ataque curto por compasso, em seno puro a 96 bpm.
  // Medir 0,5 s no corpo de cada nota sem consultar o plano de síntese.
  const rate=rendered.sampleRate;
  const barFrames=rate*4*60/96;
  const cycles=sequence.map(()=>0);
  let frame=0,previous=0;
  for (const block of rendered.blocks()) for (const sample of block.left) {
    const bar=Math.floor(frame/barFrames);
    const within=frame%barFrames;
    if (within>=0.04*rate && within<0.54*rate && previous<=0 && sample>0)
      cycles[bar]=cycles[bar]!+1;
    previous=sample;
    frame++;
  }
  expect(frame).toBe(rendered.frames);
  const heard=cycles.map(n=>Math.round(69+12*Math.log2(2*n/440)));
  expect(heard).toEqual(sequence.map(i=>60+i));
  delete file.score.parts[0]!.measures[7]!.voices[0]!.events[0]!.marks;
  const issue=/compasso 6.*Coda/i;
  expect(()=>timing(file)).toThrow(issue);
  expect(()=>midiBytes(file)).toThrow(issue);
  expect(()=>renderPcm(file,{light:true})).toThrow(issue);
  expect(attacks(file,true)).toEqual([[60,61,62,63,64,65,66,67]]);
});

test("M11 · as duas estrofes da voz dois continuam na mesma voz no arquivo e na volta de MXL",async()=>{
  const p=createScore("Vozes e sílabas","voice",1);
  const [first,second]=p.score.parts[0]!.measures[0]!.voices;
  writeAt(first!,[0,1],[1,1],60);
  for (const at of [[0,1],[1,4],[1,2],[3,4]] as const) writeAt(second!,at,[1,4],72);
  const start=second!.events[0]!.id;
  p.score=addLyrics(p.score,second!.id,start,1,"Pa-ta _ sol","pt-BR");
  p.score=addLyrics(p.score,second!.id,start,2,"Ce-do _ ar","pt-BR");
  const file=await reopen(p);
  const doc=xml(file);
  expect(doc.match(/<syllabic>begin<\/syllabic>/g)).toHaveLength(2);
  expect(doc.match(/<extend type="start"/g)).toHaveLength(2);
  expect(doc.match(/<extend type="stop"/g)).toHaveLength(2);
  const imported=readXml(writeXml(file,"mxl").bytes).project;
  for (const project of [file,imported]) {
    const voices=project.score.parts[0]!.measures[0]!.voices;
    const lyrics=voices.map(v=>v.events.filter(e=>e.kind==="note").map(e=>e.lyrics??[]));
    expect(lyrics[0]).toEqual([[]]);
    expect(lyrics[1]).toEqual([["Pa-","Ce-"],["ta","do"],["_","_"],["sol","ar"]]);
  }
});
