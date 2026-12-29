import { expect, test } from "vitest";
import { parseProject, readProject, writeProject, type Project } from "../../src/core/archive";
import { profile, type Instrument } from "../../src/core/instruments/profile";
import { playerPlan } from "../../src/core/instruments/players";
import { updatePlayers } from "../../src/web/ensemble/Players";
import * as formation from "../../src/web/ensemble/formation";
import { createScore, writeAt } from "../../src/web/music";

type Report={
  semitones:number; pitches:number; warning:number; outside:number; keys:number;
  chords:number; reviews:number; removedTabs:number; missingTabs:number;
  linkedPlayers:number; ties:number; requiresConfirmation:boolean;
  sample?:{before:number;after:number;writtenBefore:number;writtenAfter:number};
  sampleChord?:{before:string;after:string};
};
type Preview=(p:Project,id:string,next:Instrument,keep?:"concert"|"written")=>Report;
function preview() {
  const fn=(formation as typeof formation & {previewInstrumentChange?:Preview}).previewInstrumentChange;
  expect(fn).toBeTypeOf("function");
  return fn!;
}
function fields(key:string, keep="concert") {
  const d=new FormData();
  d.set("instrument",key);
  d.set("action","replace");
  d.set("view","written");
  d.set("keep",keep);
  return d;
}

test("SM-36 · manter a escrita não deixa alterações parciais quando uma apojatura excede o MIDI",()=>{
  const p=createScore("Limite","clarinet",1);
  const a=p.score.parts[0]!;
  const v=a.measures[0]!.voices[0]!;
  writeAt(v,[0,1],[1,4],60);
  writeAt(v,[1,4],[1,4],62);
  Object.assign(v.events[1]!,{grace:[126]});
  const before=structuredClone(p);
  expect(()=>formation.replaceInstrument(p,a.id,profile("flute"),"written")).toThrow(/MIDI/);
  expect(p).toEqual(before);
});

test("SM-36 · na prévia padrão muda a altura escrita e o alerta distingue extensão sugerida e absoluta",()=>{
  const p=createScore("Extensão","clarinet",1);
  const a=p.score.parts[0]!;
  const v=a.measures[0]!.voices[0]!;
  writeAt(v,[0,1],[1,4],60);
  Object.assign(v.events[0]!,{extra:[59],grace:[99]});
  const before=structuredClone(p);
  expect(preview()(p,a.id,profile("flute"))).toMatchObject({
    semitones:0,pitches:3,warning:1,outside:1,requiresConfirmation:true,
    sample:{before:60,after:60,writtenBefore:62,writtenAfter:60},
  });
  const d=fields("flute");
  expect(()=>updatePlayers(p,a.id,d)).toThrow(/confirm/i);
  expect(p).toEqual(before);
  d.set("confirmChange","on");
  updatePlayers(p,a.id,d);
  expect(v.events).toEqual(before.score.parts[0]!.measures[0]!.voices[0]!.events);
});

test("SM-36 · manter Ré4 escrito transpõe a harmonia, as duas armaduras iniciais e todas as alturas uma vez",async()=>{
  const p=createScore("Manter a leitura",["clarinet","piano"],2);
  const a=p.score.parts[0]!, bar=a.measures[0]!, v=bar.voices[0]!;
  p.layouts.breaks.push(a.measures[1]!.id);
  p.score.players=[{id:"estante",name:"Madeiras 1"}];
  bar.players=[{playerId:"estante",from:[0,1],to:[1,1]}];
  writeAt(v,[0,1],[1,4],60);
  writeAt(v,[1,4],[1,4],60);
  const diagram={strings:[64,59,55],capo:0,firstFret:1,frets:[0,1,0],fingers:[null,1,null]};
  Object.assign(v.events[0]!,{chord:"C/E",diagram,extra:[64,67],grace:[62],marks:["tie"],lyrics:["Luz"]});
  Object.assign(v.events[1]!,{chord:"texto livre"});
  const before=structuredClone(p);
  const d=fields("flute","written");
  expect(()=>updatePlayers(p,a.id,d)).toThrow(/confirm/i);
  expect(p).toEqual(before);
  expect(preview()(p,a.id,profile("flute"),"written")).toMatchObject({
    semitones:2,pitches:5,keys:2,chords:1,reviews:2,linkedPlayers:1,ties:1,requiresConfirmation:true,
    sample:{before:60,after:62,writtenBefore:62,writtenAfter:62},sampleChord:{before:"C/E",after:"D/F#"},
  });
  expect(p).toEqual(before);
  d.set("confirmChange","on");
  updatePlayers(p,a.id,d);
  expect(a.measures.map(m=>m.key)).toEqual(["D","D"]);
  expect(v.events[0]).toMatchObject({
    midi:62,extra:[66,69],grace:[64],marks:["tie"],lyrics:["Luz"],chord:"D/F#",diagram,
    chordReview:{original:"C/E",reason:"diagram",semitones:2},duration:[1,4],
  });
  expect(v.events[1]).toMatchObject({midi:62,chord:"texto livre",chordReview:{reason:"text"}});
  expect(playerPlan(p,"estante").notes[0]).toMatchObject({written:[62,66,69],real:[62,66,69]});
  expect(p.score.parts[1]).toEqual(before.score.parts[1]);
  expect(bar.players).toEqual(before.score.parts[0]!.measures[0]!.players);
  expect(await readProject(await writeProject(p))).toEqual({status:"ok",project:p});
});

test("SM-36 · uma TAB compatível conserva as cordas e retirá-la exige decisão antes de trocar por sopro",()=>{
  const p=createScore("Digitação","guitar",1);
  const a=p.score.parts[0]!, v=a.measures[0]!.voices[0]!;
  writeAt(v,[0,1],[1,4],64);
  Object.assign(v.events[0]!,{tab:{string:1,fret:0},extra:[60],extraTabs:[{string:2,fret:1}]});
  const original=structuredClone(v.events);
  formation.replaceInstrument(p,a.id,profile("guitar7"),"concert");
  expect(v.events).toEqual(original);
  const before=structuredClone(p);
  expect(preview()(p,a.id,profile("flute"))).toMatchObject({removedTabs:2,requiresConfirmation:true});
  const d=fields("flute");
  expect(()=>updatePlayers(p,a.id,d)).toThrow(/confirm/i);
  expect(p).toEqual(before);
  d.set("confirmChange","on");
  updatePlayers(p,a.id,d);
  expect(v.events[0]).toMatchObject({midi:64,extra:[60]});
  expect(v.events[0]).not.toHaveProperty("tab");
  expect(v.events[0]).not.toHaveProperty("extraTabs");
  expect(parseProject(p)).toEqual(p);
});

test("SM-36 · as posições impossíveis são anunciadas, as demais são atribuídas sem corda duplicada",()=>{
  const p=createScore("Sem posição","flute",1);
  const a=p.score.parts[0]!, v=a.measures[0]!.voices[0]!;
  writeAt(v,[0,1],[1,4],64);
  Object.assign(v.events[0]!,{extra:[60,24]});
  const before=structuredClone(p);
  expect(preview()(p,a.id,profile("guitar"))).toMatchObject({missingTabs:1,requiresConfirmation:true});
  const d=fields("guitar");
  expect(()=>updatePlayers(p,a.id,d)).toThrow(/confirm/i);
  expect(p).toEqual(before);
  d.set("confirmChange","on");
  updatePlayers(p,a.id,d);
  expect(v.events[0]).toMatchObject({midi:64,extra:[60,24],tab:{string:1,fret:0},extraTabs:[{string:2,fret:1},null]});
  expect(parseProject(p)).toEqual(p);
});

test("SM-36 · bloquear a perda de pauta cruzada e de golpes ligados a um mapa",()=>{
  for (const key of ["piano","kit"]) {
    const p=createScore("Vínculos",key,1);
    const a=p.score.parts[0]!, v=a.measures[0]!.voices[0]!;
    writeAt(v,[0,1],[1,4],key==="kit" ? 36 : 60);
    Object.assign(v.events[0]!,key==="kit" ? {hit:"kick"} : {crossStaff:true});
    const before=structuredClone(p);
    expect(()=>formation.replaceInstrument(p,a.id,profile("flute"),"concert")).toThrow(/pauta|golpe/i);
    expect(p).toEqual(before);
  }
});
