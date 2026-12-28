import { expect, test } from "vitest";
import { parseProject, readProject, writeProject, type Project } from "../../../src/core/archive";
import type { Measure, MusicEvent, Part, Score } from "../../../src/core/model";
import { midiBytes } from "../../../src/core/play/midi";
import { timeline } from "../../../src/core/play/timeline";
import { collectAttacks, connect } from "../../../src/core/ties";
import { blankStaff, createScore, writeAt } from "../../../src/web/music";

type Note = Extract<MusicEvent,{kind:"note"}>;
type API = {
  canCrossStaff: (p:Project,staffId:string)=>boolean;
  setCrossStaff: (p:Project,eventId:string,other:boolean)=>void;
  crossStaffMoves: (part:Part,index:number)=>{ note:Note; from:string; to:string; voiceId:string; voice:number }[];
  validateCrossStaff: (score:Score)=>void;
};
const loaded=import.meta.glob<API>("../../../src/core/instruments/cross-staff.ts",{eager:true})["../../../src/core/instruments/cross-staff.ts"];
function api() {
  expect(loaded?.setCrossStaff).toBeTypeOf("function");
  expect(loaded?.crossStaffMoves).toBeTypeOf("function");
  return loaded!;
}
function put(m:Measure,midi:number,voice=0) {
  const v=m.voices[voice]!;
  writeAt(v,[0,1],[1,1],midi);
  const e=v.events[0]!;
  if (e.kind!=="note") throw new Error("A preparação do piano falhou.");
  return e;
}

test("SM-36 · trocar a pauta de exibição de um acorde mantém voz, instante, duração e âncoras nas duas mãos",async()=>{
  const {canCrossStaff,setCrossStaff,crossStaffMoves,validateCrossStaff}=api();
  const p=createScore("Duas mãos",["piano","flute"],2);
  const part=p.score.parts[0]!, lower=part.staves![0]!;
  const right=put(part.measures[1]!,57,1);
  const left=put(lower.measures[1]!,65);
  put(lower.measures[1]!,43,1);
  Object.assign(right,{extra:[60,64],grace:[55],lyrics:["Vem‿o","Vai"],chord:"Am",gate:80,stem:"down"});
  Object.assign(left,{text:"mão esquerda",marks:["staccato"]});
  const original=structuredClone(p);
  const midi=midiBytes(p), performance=timeline(p);
  expect(canCrossStaff(p,part.id)).toBe(true);
  expect(canCrossStaff(p,lower.id)).toBe(true);
  expect(canCrossStaff(p,p.score.parts[1]!.id)).toBe(false);
  setCrossStaff(p,right.id,true);
  setCrossStaff(p,left.id,true);
  setCrossStaff(p,right.id,true);
  const expected=structuredClone(original);
  const upperVoice=expected.score.parts[0]!.measures[1]!.voices[1]!;
  const lowerVoice=expected.score.parts[0]!.staves![0]!.measures[1]!.voices[0]!;
  Object.assign(upperVoice.events[0]!,{crossStaff:true});
  Object.assign(lowerVoice.events[0]!,{crossStaff:true});
  expect(p).toEqual(expected);
  validateCrossStaff(p.score);
  expect(crossStaffMoves(part,0)).toEqual([]);
  const moves=crossStaffMoves(part,1);
  expect(moves).toEqual([
    {note:right,from:part.id,to:lower.id,voiceId:upperVoice.id,voice:1},
    {note:left,from:lower.id,to:part.id,voiceId:lowerVoice.id,voice:0},
  ]);
  expect(moves[0]!.note).toBe(right);
  expect(moves[1]!.note).toBe(left);
  expect(midiBytes(p)).toEqual(midi);
  expect(timeline(p)).toEqual(performance);
  expect(await readProject(await writeProject(p))).toEqual({status:"ok",project:expected});
  setCrossStaff(p,left.id,false);
  setCrossStaff(p,right.id,false);
  expect(p).toEqual(original);
});

test("SM-36 · uma ligadura entre pautas mantém um ataque e o fim da nota na voz lógica",()=>{
  const {setCrossStaff,crossStaffMoves}=api();
  const p=createScore("Sustentação","piano",2);
  const part=p.score.parts[0]!, lower=part.staves![0]!;
  const [a,b]=lower.measures as [Measure,Measure];
  const first=put(a,60), second=put(b,60);
  a.voices[0]!.events[0]=connect(first,second,"tie");
  const midi=midiBytes(p), before=timeline(p);
  const attacks=()=>collectAttacks(lower.measures.flatMap(bar=>bar.voices[0]!.events));
  expect(attacks()).toEqual([{id:first.id,midi:60,start:[0,1],duration:[2,1]}]);
  setCrossStaff(p,second.id,true);
  expect(crossStaffMoves(part,1)[0]).toMatchObject({to:part.id,from:lower.id,note:{id:second.id}});
  expect(attacks()).toEqual([{id:first.id,midi:60,start:[0,1],duration:[2,1]}]);
  expect(timeline(p)).toEqual(before);
  expect(midiBytes(p)).toEqual(midi);
});

test("SM-36 · duas pautas de intérpretes distintos ou três pautas do mesmo instrumento não são um piano de duas pautas",()=>{
  const {setCrossStaff,canCrossStaff,crossStaffMoves,validateCrossStaff}=api();
  const p=createScore("Instrumentos independentes",["flute","clarinet","piano"],1);
  const first=p.score.parts[0]!, piano=p.score.parts[2]!;
  piano.staves!.push(blankStaff(piano.measures,"bass"));
  const a=put(first.measures[0]!,60), b=put(piano.measures[0]!,60);
  const original=structuredClone(p);
  expect(canCrossStaff(p,first.id)).toBe(false);
  expect(canCrossStaff(p,piano.staves![1]!.id)).toBe(false);
  expect(canCrossStaff(p,"inexistente")).toBe(false);
  for (const note of [a,b]) expect(()=>setCrossStaff(p,note.id,true)).toThrow(/duas pautas/i);
  expect(()=>setCrossStaff(p,"inexistente",true)).toThrow(/nota|evento/i);
  expect(crossStaffMoves(first,0)).toEqual([]);
  expect(p).toEqual(original);
  validateCrossStaff(p.score);
  Object.assign(a,{crossStaff:true});
  expect(()=>validateCrossStaff(p.score)).toThrow(/duas pautas/i);
  expect(()=>parseProject(p)).toThrow(/duas pautas/i);
});

test("SM-36 · a pauta do piano legado vem da parte e preserva o vínculo após uma cópia da obra",()=>{
  const {canCrossStaff,setCrossStaff,crossStaffMoves}=api();
  const p=createScore("Piano anterior","piano",1);
  p.instruments=[{id:"piano",name:"Piano anterior",writtenOffset:0}];
  const part=p.score.parts[0]!, other=part.staves![0]!;
  const note=put(part.measures[0]!,58);
  expect(canCrossStaff(p,part.id)).toBe(true);
  setCrossStaff(p,note.id,true);
  const copy=structuredClone(p);
  const copied=copy.score.parts[0]!;
  copied.id="outra-parte";
  copied.staves![0]!.id="outra-pauta";
  expect(parseProject(copy)).toEqual(copy);
  expect(crossStaffMoves(copied,0)[0]).toMatchObject({from:"outra-parte",to:"outra-pauta"});
  expect(crossStaffMoves(part,0)[0]!.to).toBe(other.id);
});

test("SM-36 · uma pausa, um compasso inexistente ou uma contraparte ausente impedem a transferência",()=>{
  const {setCrossStaff,crossStaffMoves,validateCrossStaff}=api();
  const p=createScore("Limites","piano",2);
  const part=p.score.parts[0]!, bar=part.measures[1]!;
  const rest=bar.voices[0]!.events[0]!;
  const before=structuredClone(p);
  expect(()=>setCrossStaff(p,rest.id,true)).toThrow(/nota|pausa/i);
  for (const index of [-1,0.5,2]) expect(()=>crossStaffMoves(part,index)).toThrow(/compasso/i);
  expect(p).toEqual(before);
  const event=put(bar,59);
  Object.assign(event,{crossStaff:true});
  part.staves![0]!.measures.pop();
  expect(()=>validateCrossStaff(p.score)).toThrow(/compasso|pauta/i);
  expect(()=>crossStaffMoves(part,1)).toThrow(/compasso|pauta/i);
});
