import { expect, test } from "vitest";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseScore, type MusicEvent } from "../../src/core/model";
import { writeProject, readProject } from "../../src/core/archive";
import { profile, type Instrument } from "../../src/core/instruments/profile";
import { analyzeChord } from "../../src/core/harmony";

type Note = Extract<MusicEvent,{kind:"note"}>;
type Api = {
  parseChord: (text:string)=>unknown;
  transposeHarmony: (note:Note,delta:number)=>void;
  validateDiagram: (value:unknown)=>unknown;
  diagramGeometry: (value:typeof shape)=>{
    width:number; height:number;
    columns:{string:number;x:number}[]; rows:{fret:number;y:number}[];
    dots:{string:number;fret:number;x:number;y:number;finger:number|null}[];
    barre?:{x1:number;x2:number;y:number};
  };
};
type Editor = {
  ChordFields: ComponentType<{event:MusicEvent;instrument:Instrument}>;
  applyChord: (note:Note, instrument:Instrument, data:FormData)=>void;
  ChordDiagram: ComponentType<{diagram:typeof shape;width?:number}>;
};
const api = import.meta.glob<Api>("../../src/core/harmony.ts",{eager:true})["../../src/core/harmony.ts"]!;
const edit = import.meta.glob<Editor>("../../src/web/lyrics/ChordFields.tsx",{eager:true})["../../src/web/lyrics/ChordFields.tsx"];
const guitar = profile("guitar");
const shape = {
  strings: [64,59,55,50,45,40], capo:0, firstFret:1, frets:[1,1,2,3,3,1], fingers:[1,1,2,4,3,1],
  barre: {from:1,to:6,fret:1,finger:1},
};
function note():Note {
  return {kind:"note", id:"n", start:[0,1], duration:[1,1], midi:60};
}
function score(event:MusicEvent) {
  return parseScore({id:"obra", title:"Diagrama", revision:2, parts:[
    { id:"parte", instrumentId:guitar.id, measures:[{id:"m", meter:[4,4], voices:[{id:"v",events:[event]}]}] },
  ]});
}

test("SM-19 a análise conserva a grafia original e separa baixo, qualidade, tensões e alterações",()=>{
  expect(api?.parseChord).toBeTypeOf("function");
  const original = "  Bbmaj7(#11,b9)/D  ";
  expect(api.parseChord(original)).toMatchObject({original,root:"Bb",quality:"maj",tensions:["7"],alterations:["#11","b9"],bass:"D"});
  expect(api.parseChord("Ré/Fá sustenido")).toMatchObject({root:"Ré",bass:"Fá sustenido"});
  expect(api.parseChord("Lám7(♭5)")).toMatchObject({root:"Lá",quality:"m",tensions:["7"],alterations:["♭5"]});
  expect(api.parseChord("C6/9/E")).toMatchObject({root:"C",tensions:["6","9"],bass:"E"});
  expect(api.parseChord("Ponte sem acompanhamento")).toBeNull();
  expect(analyzeChord("  Bbmaj7(#11,b9)/D  ",2)).toEqual({text:"  Cmaj7(#11,b9)/E  ",review:false});
});

test("símbolo incompleto e sequência inválida não devem virar cifras transponíveis",()=>{
  for (const text of ["C7(,9)","C7(9,)","C7(9,,11)","Dmmajmaj","C12345","C/9","C#7/voz","C7sus/"]) {
    expect(analyzeChord(text,2),text).toEqual({text,review:true});
  }
  for (const text of ["C7M","Dm7(9)","C7sus4","G7(♭9,#11)","Dó menor","E7/G#","Fadd9"]) {
    expect(analyzeChord(text,0),text).toEqual({text,review:false});
  }
});

test("a transposição deixa texto livre intacto e solicita revisão acumulada sem apagar o desenho",()=>{
  expect(api?.transposeHarmony).toBeTypeOf("function");
  const a=Object.assign(note(),{chord:"  Voz livre  "});
  api.transposeHarmony(a,2);
  expect(a).toMatchObject({chord:"  Voz livre  ",chordReview:{original:"  Voz livre  ",semitones:2,reason:"text"}});
  const b=Object.assign(note(),{chord:"F",diagram:structuredClone(shape)});
  api.transposeHarmony(b,2);
  expect(b).toMatchObject({chord:"G",diagram:shape,chordReview:{original:"F",semitones:2,reason:"diagram"}});
  api.transposeHarmony(b,1);
  expect(b).toMatchObject({chord:"G#",diagram:shape,chordReview:{original:"F",semitones:3,reason:"diagram"}});
  api.transposeHarmony(b,-3);
  expect(b).not.toHaveProperty("chordReview");
  expect(b.chord).toBe("F");
  const c=Object.assign(note(),{chord:"F",diagram:structuredClone(shape)});
  api.transposeHarmony(c,12);
  expect(c).not.toHaveProperty("chordReview");
  const d=Object.assign(note(),{chord:"  Entrada  ",diagram:structuredClone(shape)});
  api.transposeHarmony(d,-2);
  expect(d).toMatchObject({chord:"  Entrada  ",chordReview:{reason:"both",semitones:-2}});
});

test("o diagrama exige uma casa e um dedo por corda, respeita pestana, posição e alcance",()=>{
  expect(api?.validateDiagram).toBeTypeOf("function");
  expect(api.validateDiagram(shape)).toEqual(shape);
  const open={strings:[69,64,60,67],capo:2,firstFret:2,frets:[null,0,2,3],fingers:[null,null,1,2]};
  expect(api.validateDiagram(open)).toEqual(open);
  for (const invalid of [
    {...shape,strings:[64]}, {...shape,capo:-1}, {...shape,firstFret:2}, {...shape,fingers:[1,1]},
    {...shape,frets:[1,1,2,3,3,0]}, {...shape,barre:{...shape.barre,to:7}},
    {...shape,barre:{...shape.barre,from:6}}, {...shape,barre:{...shape.barre,finger:3}},
    {...open,fingers:[null,2,1,2]}, {...open,frets:[null,0,2,50]}, {...open,strings:[69,64,126,67]},
    {...open,frets:[null,null,null,null],fingers:[null,null,null,null]}, {...open,extra:true},
  ]) {
    expect(()=>api.validateDiagram(invalid)).toThrow();
    expect(()=>score(Object.assign(note(),{chord:"F",diagram:invalid}))).toThrow();
  }
});

test("a caixa de cifra preserva o texto, grava a afinação e elimina análise e revisão obsoletas",async()=>{
  expect(edit?.ChordFields).toBeTypeOf("function");
  const n=note(), data=new FormData();
  data.set("value","F"); data.set("diagram","on"); data.set("firstFret","1");
  data.set("barre","on"); data.set("barreFrom","1"); data.set("barreTo","6");
  data.set("barreFret","1"); data.set("barreFinger","1");
  shape.frets.forEach((v,i)=>data.set("fret"+(i+1),String(v)));
  shape.fingers.forEach((v,i)=>data.set("finger"+(i+1),String(v)));
  edit!.applyChord(n,guitar,data);
  expect(n).toMatchObject({chord:"F",chordAnalysis:{original:"F",root:"F"},diagram:shape});
  api.transposeHarmony(n,2);
  expect(n).toMatchObject({chord:"G",chordAnalysis:{root:"G"},chordReview:{original:"F"}});
  const project={score:score(n),instruments:[guitar],layouts:{view:"written",breaks:[]}};
  expect(await readProject(await writeProject(project))).toEqual({status:"ok",project});
  const html = renderToStaticMarkup(createElement(edit!.ChordFields,{event:n,instrument:guitar}));
  expect(html).toContain('name="value"');
  expect(html).toContain('aria-live="polite"');
  expect(html).toContain('name="barreFret"');
  expect(html).toMatch(/revis/i);
  data.delete("diagram"); data.set("value","  Entrada livre  ");
  edit!.applyChord(n,guitar,data);
  expect(n.chord).toBe("  Entrada livre  ");
  for(const field of ["diagram","chordAnalysis","chordReview"]) expect(n).not.toHaveProperty(field);
  data.set("value"," ");
  edit!.applyChord(n,guitar,data);
  expect(n).not.toHaveProperty("chord");
});

test("formulário inválido não grava parte da cifra nem escolhe digitação por conta própria",()=>{
  expect(edit?.applyChord).toBeTypeOf("function");
  const n=Object.assign(note(),{chord:"D/F#"}), before=structuredClone(n), data=new FormData();
  data.set("diagram","on"); data.set("value","C"); data.set("firstFret","1");
  expect(()=>edit!.applyChord(n,guitar,data)).toThrow();
  expect(n).toEqual(before);
  data.delete("diagram"); data.set("value","X".repeat(129));
  expect(()=>edit!.applyChord(n,guitar,data)).toThrow();
  expect(n).toEqual(before);
});

test("o desenho coloca a primeira corda à direita e alinha a pestana às duas cordas extremas",()=>{
  expect(api?.diagramGeometry).toBeTypeOf("function");
  const g=api.diagramGeometry(shape);
  const left=g.columns.find(v=>v.string===6)!.x, right=g.columns.find(v=>v.string===1)!.x;
  expect(left).toBeLessThan(right);
  expect(g.barre).toMatchObject({x1:left,x2:right});
  expect(g.dots.find(v=>v.string===3)).toMatchObject({fret:2,finger:2});
  expect(g.dots.every(v=>v.x>0 && v.x<g.width && v.y>0 && v.y<g.height)).toBe(true);
  expect(g.rows.map(v=>v.fret)).toEqual([1,2,3,4]);
  expect(edit?.ChordDiagram).toBeTypeOf("function");
  const html=renderToStaticMarkup(createElement(edit!.ChordDiagram,{diagram:shape,width:160}));
  expect(html).toContain("<svg");
  expect(html).toContain('role="img"');
  expect(html).toMatch(/pestana/i);
});
