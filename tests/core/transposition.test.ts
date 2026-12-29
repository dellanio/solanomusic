import { expect, test } from "vitest";
import { parseProject, readProject, writeProject, type Project } from "../../src/core/archive";
import { tabPitch } from "../../src/core/instruments/tab";
import { parseChord } from "../../src/core/harmony";
import { connect } from "../../src/core/ties";
import { type Measure, type MusicEvent } from "../../src/core/model";
import { createScore, writeAt } from "../../src/web/music";
import ensemble from "../fixtures/ensemble.json";

type Options = {
  partId?:string; start?:number; end?:number; semitones?:number; target?:string;
  direction?:"up"|"down"|"nearest"; keys?:boolean; chords?:boolean;
  spelling?:"auto"|"flat"|"sharp"; allowUnfingered?:boolean;
};
type API = {
  previewTransposition:(p:Project,options:Options)=>{semitones:number;resultKey:string};
  transposeMusic:(p:Project,options:Options)=>Project;
  transposeProject:(p:Project,delta:number)=>Project;
};
const loaded=import.meta.glob<API>("../../src/core/transposition.ts",{eager:true})["../../src/core/transposition.ts"];
function api() {
  expect(loaded?.previewTransposition).toBeTypeOf("function");
  expect(loaded?.transposeMusic).toBeTypeOf("function");
  return loaded!;
}
type Note=Extract<MusicEvent,{kind:"note"}>;
function at(m:Measure,voice=0) {
  const e=m.voices[voice]!.events[0]!;
  if(e.kind!=="note") throw new Error("Falta uma nota na amostra.");
  return e;
}
function put(m:Measure,midi:number,voice=0):Note {
  writeAt(m.voices[voice]!,[0,1],[1,1],midi);
  return at(m,voice);
}

test("SM-05 · F02 distingue som real e escrita na prévia e conserva a bateria do formato legado",async()=>{
  const {previewTransposition,transposeMusic,transposeProject}=api();
  const p=parseProject(ensemble);
  const before=structuredClone(p);
  const options={semitones:2};
  const summary=previewTransposition(p,options);
  expect(summary).toMatchObject({semitones:2,sourceKey:"C",resultKey:"D",parts:5,skipped:1,notes:5,
    sample:{before:60,after:62,writtenBefore:62,writtenAfter:64}});
  expect(p).toEqual(before);
  const next=transposeMusic(p,options);
  expect(next).toEqual(transposeProject(p,2));
  expect(next.score.revision).toBe(19);
  expect(next.score.parts[5]).toEqual(before.score.parts[5]);
  expect(next.score.parts.map(item=>at(item.measures[0]!).midi)).toEqual([62,62,74,50,62,38]);
  expect(at(next.score.parts[3]!.measures[0]!).chord).toBe("D");
  expect(at(next.score.parts[4]!.measures[0]!).lyric).toBe("Lá");
  expect(next.instruments).toEqual(before.instruments);
  expect(next.layouts).toEqual(before.layouts);
  const restored=await readProject(await writeProject(next));
  expect(restored).toMatchObject({status:"ok",project:next});
  p.layouts.view="concert";
  expect(transposeMusic(p,options).score).toEqual(next.score);
  p.layouts.view="written";
  expect(p).toEqual(before);
});

test("SM-05 · o trecho inclui todas as pautas e vozes da parte e recompõe a armadura ao sair",()=>{
  const {transposeMusic}=api();
  const p=createScore("Dois sistemas",["flute","piano"],5);
  const piano=p.score.parts[1]!;
  for(const staff of [piano,piano.staves![0]!]) {
    staff.measures[0]!.key="Bb";
    staff.measures[2]!.key="F";
    staff.measures[4]!.key="E";
    for(const m of staff.measures) {
      const n=put(m,58);
      Object.assign(n,{extra:[62,65],grace:[57],lyrics:["Lu-","Va-"],marks:["staccato"]});
      m.voices[0]!.lyricLanguages=["pt-BR","it"];
      put(m,46,1);
    }
  }
  const before=structuredClone(p);
  const next=transposeMusic(p,{partId:piano.id,start:1,end:2,semitones:2});
  expect(next.score.parts[0]).toEqual(before.score.parts[0]);
  const result=next.score.parts[1]!;
  for(const staff of [result,result.staves![0]!]) {
    expect(staff.measures.map(m=>m.key)).toEqual(["Bb","C","G","F","E"]);
    expect(staff.measures.map(m=>at(m).midi)).toEqual([58,60,60,58,58]);
    expect(staff.measures.map(m=>at(m,1).midi)).toEqual([46,48,48,46,46]);
    const m=staff.measures[1]!;
    expect(m.voices[0]!.lyricLanguages).toEqual(["pt-BR","it"]);
    expect(at(m)).toEqual({...at((staff.id===result.id ? piano : piano.staves![0]!).measures[1]!),
      midi:60,extra:[64,67],grace:[59]});
  }
  expect(p).toEqual(before);
  expect(parseProject(next)).toEqual(next);
});

test("SM-05 · o tom de destino respeita a direção, o modo e as modulações internas",()=>{
  const {previewTransposition,transposeMusic}=api();
  const p=createScore("Direções","clarinet",4);
  const ms=p.score.parts[0]!.measures;
  ms[0]!.key="Dm";
  ms[2]!.key="Gm";
  ms[3]!.key="C";
  put(ms[1]!,62);
  put(ms[2]!,67);
  const range={start:1,end:2,target:"Cm"};
  expect(previewTransposition(p,{...range,direction:"up"}).semitones).toBe(10);
  expect(previewTransposition(p,{...range,direction:"down"}).semitones).toBe(-2);
  const shifted=transposeMusic(p,{...range,direction:"nearest"}).score.parts[0]!.measures;
  expect(shifted.map(m=>m.key)).toEqual(["Dm","Cm","Fm","C"]);
  expect(at(shifted[1]!).midi).toBe(60);
  expect(at(shifted[2]!).midi).toBe(65);
  expect(()=>transposeMusic(p,{...range,target:"C",direction:"up"})).toThrow(/maior|menor|modo/i);
});

test("SM-05 · grafia explícita alcança a nota, a armadura, a raiz e o baixo da cifra",()=>{
  const {transposeMusic}=api();
  const p=createScore("Grafia","voice",2);
  const ms=p.score.parts[0]!.measures;
  ms[0]!.key="C";
  Object.assign(put(ms[0]!,60),{chord:"C7/G",accidental:"n"});
  Object.assign(put(ms[1]!,63),{chord:"Ré♯m/Sol♯"});
  const flat=transposeMusic(p,{semitones:1,spelling:"flat"}).score.parts[0]!.measures;
  expect(flat[0]!.key).toBe("Db");
  expect(at(flat[0]!)).toMatchObject({midi:61,accidental:"b",chord:"Db7/Ab",chordAnalysis:parseChord("Db7/Ab")});
  const sharp=transposeMusic(p,{semitones:1,spelling:"sharp"}).score.parts[0]!.measures;
  expect(sharp[0]!.key).toBe("C#");
  expect(at(sharp[0]!)).toMatchObject({midi:61,accidental:"#",chord:"C#7/G#"});
  const latin=transposeMusic(p,{semitones:2,spelling:"flat"}).score.parts[0]!.measures;
  expect(at(latin[1]!).chord).toBe("Fám/Si♭");
  const kept=transposeMusic(p,{semitones:-1,keys:false,chords:false}).score.parts[0]!.measures;
  expect(kept.map(m=>m.key)).toEqual(["C",undefined]);
  expect(at(kept[0]!)).toMatchObject({midi:59,chord:"C7/G"});
  expect(at(kept[0]!)).not.toHaveProperty("accidental");
  expect(at(kept[1]!).chord).toBe("Ré♯m/Sol♯");
});

test("SM-05 · preserva texto livre, elisões e âncoras ao revisar uma cifra",()=>{
  const {previewTransposition,transposeMusic}=api();
  const p=createScore("Texto livre","voice",1);
  const n=put(p.score.parts[0]!.measures[0]!,60);
  Object.assign(n,{chord:" Entra o coro ",lyrics:["Vem‿o","Va-"],text:"Respirar"});
  expect(previewTransposition(p,{semitones:2})).toMatchObject({reviews:1});
  const after=transposeMusic(p,{semitones:2});
  expect(at(after.score.parts[0]!.measures[0]!)).toEqual({...n,midi:62,
    chordReview:{original:" Entra o coro ",semitones:2,reason:"text"}});
  expect(n.chordReview).toBeUndefined();
});

test("SM-05 · TAB do acorde mantém as cordas possíveis e exige consentimento para uma posição ausente",()=>{
  const {previewTransposition,transposeMusic}=api();
  const p=createScore("Cordas","guitar",1);
  const n=put(p.score.parts[0]!.measures[0]!,40);
  Object.assign(n,{tab:{string:6,fret:0},extra:[64],extraTabs:[{string:1,fret:0}]});
  const before=structuredClone(p);
  const valid=transposeMusic(p,{semitones:2});
  const after=at(valid.score.parts[0]!.measures[0]!);
  expect(after).toMatchObject({midi:42,tab:{string:6,fret:2},extra:[66],extraTabs:[{string:1,fret:2}]});
  expect(tabPitch(valid.instruments[0]!,after.tab!)).toBe(42);
  expect(previewTransposition(p,{semitones:-1})).toMatchObject({tabs:2,missingTabs:1,outside:1});
  expect(()=>transposeMusic(p,{semitones:-1})).toThrow(/TAB|digitação/i);
  const partial=transposeMusic(p,{semitones:-1,allowUnfingered:true});
  const moved=at(partial.score.parts[0]!.measures[0]!);
  expect(moved.tab).toBeUndefined();
  expect(tabPitch(partial.instruments[0]!,moved.extraTabs![0]!)).toBe(63);
  expect(p).toEqual(before);
});

test("SM-05 · uma ligação de prolongamento não pode atravessar os limites do trecho",()=>{
  const {previewTransposition,transposeMusic}=api();
  const p=createScore("Sustentação","flute",2);
  const [a,b]=p.score.parts[0]!.measures as [Measure,Measure];
  const first=put(a,60), second=put(b,60);
  a.voices[0]!.events[0]=connect(first,second,"tie");
  for (const range of [{start:1},{end:0}]) {
    expect(()=>previewTransposition(p,{...range,semitones:2})).toThrow(/ligadura/i);
    expect(()=>transposeMusic(p,{...range,semitones:2})).toThrow(/ligadura/i);
  }
  const both=transposeMusic(p,{semitones:2}).score.parts[0]!.measures;
  expect(at(both[0]!)).toMatchObject({midi:62,marks:["tie"]});
  expect(at(both[1]!).midi).toBe(62);
  a.voices[0]!.events[0]=connect(first,second,"slur");
  expect(at(transposeMusic(p,{semitones:2,start:1}).score.parts[0]!.measures[1]!).midi).toBe(62);
});

test("SM-05 · valida escopo, limites e ornamentação antes de alterar a obra",()=>{
  const {previewTransposition,transposeMusic}=api();
  const p=createScore("Limites",["timpani","kit"],2);
  const n=put(p.score.parts[0]!.measures[0]!,56);
  const kit=p.score.parts[1]!;
  put(kit.measures[0]!,38);
  expect(previewTransposition(p,{semitones:2})).toMatchObject({outside:1,parts:1,skipped:1});
  expect(()=>transposeMusic(p,{partId:kit.id,semitones:2})).toThrow(/percussão|altura definida/i);
  expect(()=>transposeMusic(p,{partId:"ausente",semitones:1})).toThrow(/parte/i);
  for (const range of [{start:-1},{end:2},{start:1,end:0},{end:0.5}])
    expect(()=>transposeMusic(p,{...range,semitones:1})).toThrow(/compasso/i);
  for (const delta of [-25,0.5,NaN,25]) expect(()=>transposeMusic(p,{semitones:delta})).toThrow(/semitons/i);
  n.grace=[127];
  const before=structuredClone(p);
  expect(()=>previewTransposition(p,{semitones:1})).toThrow(/MIDI/);
  expect(()=>transposeMusic(p,{semitones:1})).toThrow(/MIDI/);
  expect(p).toEqual(before);
});

test("SM-05 · as 30 armaduras preservam modo e distância nas três grafias e direções",()=>{
  const {previewTransposition}=api();
  const p=createScore("Catálogo de armaduras","clarinet",1);
  const bar=p.score.parts[0]!.measures[0]!;
  put(bar,60);
  const before=structuredClone(p);
  // Índice = classe MIDI da tônica. Duas grafias na mesma posição são enarmônicas.
  const signatures=[
    [["C"],["C#","Db"],["D"],["Eb"],["E"],["F"],["F#","Gb"],["G"],["Ab"],["A"],["Bb"],["B","Cb"]],
    [["Cm"],["C#m"],["Dm"],["D#m","Ebm"],["Em"],["Fm"],["F#m"],["Gm"],["G#m","Abm"],["Am"],["A#m","Bbm"],["Bm"]],
  ];
  const issues:string[]=[];
  let intervals=0, targets=0;
  for (const mode of signatures) for (const [origin,keys] of mode.entries()) for (const key of keys) {
    bar.key=key;
    for (const spelling of ["flat","sharp","auto"] as const) for (let semitones=-24; semitones<=24; semitones++) {
      if (!semitones) continue;
      const result=previewTransposition(p,{semitones,spelling});
      const expected=mode[(origin+semitones+24)%12]!;
      intervals++;
      if (!expected.includes(result.resultKey) || result.semitones!==semitones)
        issues.push([key,spelling,semitones,result.resultKey].join(" "));
    }
    for (const [goal,names] of mode.entries()) {
      if (goal===origin) continue;
      for (const target of names) for (const direction of ["up","down","nearest"] as const) {
        const result=previewTransposition(p,{target,direction});
        const d=result.semitones;
        targets++;
        if ((origin+d+24)%12!==goal || result.resultKey!==target ||
          (direction==="up" && (d<=0 || d>=12)) || (direction==="down" && (d>=0 || d<=-12)) ||
          (direction==="nearest" && Math.abs(d)>6))
          issues.push([key,direction,target,d,result.resultKey].join(" "));
      }
    }
  }
  delete bar.key;
  expect(p).toEqual(before);
  expect([intervals,targets]).toEqual([4320,1224]);
  expect(issues).toEqual([]);
});
