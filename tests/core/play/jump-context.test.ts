import { expect, test } from "vitest";
import { midiBytes } from "../../../src/core/play/midi";
import { audioPlan } from "../../../src/core/play/plan";
import { expandRoute, performanceBars, RouteIssue } from "../../../src/core/play/route";
import { prepareStudy, studyBars } from "../../../src/core/play/study";
import { example, messages, signs } from "./sample";

function twoEndings() {
  const { p, measures:m } = example(7);
  p.layouts.bpm = 120;
  m[0]!.bar = "repeatStart";
  m[2]!.bar = "repeatEnd";
  signs(m[2]!, "volta1");
  signs(m[3]!, "volta2");
  return { p, m };
}

test.each([false,true])("M10 · iniciar direto na segunda casa recupera a visita escrita, A–B %s", range=>{
  const { p, m } = twoEndings();
  signs(m[0]!, "program:24", "p");
  Object.assign(m[2]!, { bpm:60 });
  signs(m[2]!, "volta1", "program:72", "ff");
  const options = { startMeasure:3, ...(range ? {endMeasure:3} : {}) };
  const complete = prepareStudy(p,{});
  const visit = complete.notes.find(n=>n.midi===63)!;
  expect(visit).toMatchObject({ velocity:47, program:24 });
  expect(visit.end-visit.start).toBe(2);
  const excerpt = prepareStudy(p,{ ...options, countIn:true });
  expect(excerpt.notes[0]).toMatchObject({ midi:63, start:0, end:2, velocity:47, program:24 });
  expect(excerpt.countIn).toBe(2);
  expect(excerpt.notes.map(n=>n.midi)).toEqual(range ? [63] : [63,64,65,66]);
  expect(audioPlan(p,options).seconds).toBe(range ? 2 : 8);
  const [conductor,track] = messages(midiBytes(p,options));
  expect(conductor!.find(e=>e.type===81)?.data).toEqual([7,161,32]);
  expect(track!.find(e=>e.status===192)?.data).toEqual([24]);
  expect(track!.find(e=>e.status===144)).toMatchObject({ tick:0, data:[63,47] });

  // A leitura linear atravessa a primeira casa e herda suas indicações.
  const linear = prepareStudy(p,{ ...options, linear:true });
  expect(linear.notes[0]).toMatchObject({ midi:63, start:0, end:4, velocity:105, program:72 });
});

test("M10 · a entrada pela Coda conserva o estado do salto e a unidade pontuada da volta",()=>{
  const { p, m } = twoEndings();
  Object.assign(m[0]!,{ bpm:80, tempoUnit:[3,8] });
  signs(m[0]!, "segno");
  signs(m[3]!, "volta2","toCoda","program:25","mp");
  signs(m[4]!, "ds");
  m[5]!.bpm=60;
  signs(m[5]!, "program:71", "ff");
  signs(m[6]!, "coda");
  m[6]!.tempoTo=80;
  expect(expandRoute(p.score)).toEqual([0,1,2,0,1,3,4,0,1,3,6]);
  const song = audioPlan(p,{});
  expect(song.notes.at(-1)).toMatchObject({ midi:66, program:25, velocity:59 });
  const excerpt = audioPlan(p,{ startMeasure:6, endMeasure:6 });
  expect(excerpt.notes).toMatchObject([{ midi:66, start:0, end:2, program:25, velocity:59 }]);
});

test.each([
  { place:"To Coda na primeira casa", index:2, sign:"toCoda", message:/Coda/i },
  { place:"D.S. encoberto pelo ritornelo", index:2, sign:"ds", message:/D\.S\./i },
  { place:"D.C. encoberto pelo ritornelo", index:2, sign:"dc", message:/D\.C\./i },
  { place:"Segno dentro da casa pulada", index:2, sign:"segno", message:/Segno/i },
])("M10 · recusa $place e deixa disponível o percurso linear",({index,sign,message})=>{
  const { p, m } = twoEndings();
  if (sign!=="segno" && sign!=="dc") signs(m[0]!, "segno");
  signs(m[index]!, "volta1", sign);
  if (sign==="toCoda" || sign==="segno") signs(m[4]!, "ds");
  if (sign==="segno") signs(m[3]!, "volta2","toCoda");
  else if (sign!=="toCoda") signs(m[1]!, "toCoda");
  signs(m[6]!, "coda");
  const original = structuredClone(p);
  for (const run of [()=>expandRoute(p.score), ()=>studyBars(p,{}), ()=>audioPlan(p,{}), ()=>midiBytes(p)]) {
    let issue:unknown;
    try { run(); } catch (error) { issue=error; }
    expect(issue).toBeInstanceOf(RouteIssue);
    expect(issue).toMatchObject({ index, reason:expect.stringMatching(message) });
  }
  const linear = {linear:true};
  expect(studyBars(p,linear).map(b=>b.index)).toEqual([0,1,2,3,4,5,6]);
  expect(messages(midiBytes(p,linear))[1]!.filter(e=>e.status===144).map(e=>e.data[0])).toEqual([60,61,62,63,64,65,66]);
  expect(p).toEqual(original);
});

test("M10 · ir para uma Coda escondida na primeira casa não pode jogar o cursor na segunda",()=>{
  const { p, m } = twoEndings();
  signs(m[0]!, "segno");
  signs(m[1]!, "toCoda");
  signs(m[2]!, "volta1", "coda");
  signs(m[4]!, "ds");
  expect(()=>expandRoute(p.score)).toThrow(/compasso 3.*Coda.*primeira casa/i);
  expect(()=>midiBytes(p)).toThrow(/compasso 3.*Coda.*primeira casa/i);
  expect(studyBars(p,{ linear:true })).toHaveLength(7);
});

test("M10 · um Segno no meio de uma primeira casa extensa não inicia a volta no trecho omitido",()=>{
  const { p, m } = twoEndings();
  signs(m[1]!, "volta1");
  signs(m[2]!, "segno");
  signs(m[3]!, "volta2","toCoda");
  signs(m[4]!, "ds");
  signs(m[6]!, "coda");
  expect(()=>prepareStudy(p,{})).toThrow(/compasso 3.*Segno.*primeira casa/i);
  expect(prepareStudy(p,{ linear:true }).notes.map(n=>n.midi)).toEqual([60,61,62,63,64,65,66]);
});

test("M10 · recortar uma casa não incorpora avisos, tempo ou programa de outro exercício",()=>{
  const { p, measures:m } = example(6);
  p.layouts.breaks=[m[2]!.id];
  signs(m[0]!, "toCoda", "ff", "program:44");
  m[0]!.bpm=40;
  signs(m[2]!, "p", "program:24");
  m[2]!.bpm=120;
  signs(m[3]!, "volta1", "ff", "program:72");
  m[3]!.bar="repeatEnd";
  m[3]!.bpm=60;
  signs(m[4]!, "volta2");
  expect(()=>prepareStudy(p,{})).toThrow(/Compasso 1.*Coda/i);
  const range = prepareStudy(p,{ startMeasure:4, endMeasure:4, countIn:true });
  expect(range.notes).toMatchObject([{ midi:64, start:0, end:2, velocity:47, program:24 }]);
  expect(range.countIn).toBe(2);
  expect(range.bars.map(b=>b.index)).toEqual([4]);
});

test("M10 · numeração reiniciada não troca o índice de navegação do aviso",()=>{
  const { p, measures:m } = example(7);
  p.layouts.breaks=[m[3]!.id];
  m[3]!.startNumber=1;
  signs(m[3]!, "segno");
  signs(m[4]!, "volta1", "toCoda");
  m[4]!.bar="repeatEnd";
  signs(m[5]!, "volta2", "ds");
  signs(m[6]!, "coda");
  for (const run of [()=>expandRoute(p.score), ()=>performanceBars(p.score,96,0,false),
    ()=>studyBars(p,{startMeasure:3}), ()=>midiBytes(p)]) {
    let issue:unknown;
    try { run(); } catch (error) { issue=error; }
    expect(issue).toMatchObject({ index:4, message:expect.stringMatching(/Compasso 2 \(posição 5\).*Coda/i) });
  }
  expect(studyBars(p,{startMeasure:3,linear:true}).map(b=>b.index)).toEqual([3,4,5,6]);
});

test("M10 · a referência zero permanece zero no diagnóstico de Coda ausente",()=>{
  const { p, measures:m } = example(2);
  m[0]!.startNumber=0;
  signs(m[0]!, "toCoda");
  expect(()=>prepareStudy(p,{})).toThrow(/Compasso 0 \(posição 1\).*Coda/i);
});

test.each([
  { place:"antes do Segno", index:0, segno:1 },
  { place:"na primeira casa omitida pelo retorno", index:2, segno:0 },
  { place:"depois do salto para a Coda", index:5, segno:0 },
  { place:"no fim de repetição com segunda casa", index:2, segno:null },
])("M10 · o Fine $place precisa interromper a execução ou indicar o conflito", ({ index, segno }) => {
  const { p, m } = twoEndings();
  if (segno !== null) {
    signs(m[segno]!, "segno");
    signs(m[4]!, "ds");
  }
  if (index === 5) {
    signs(m[3]!, "volta2", "toCoda");
    signs(m[6]!, "coda");
  }
  signs(m[index]!, ...(index === 2 ? ["volta1"] : []), "fine");
  const reason = new RegExp("Compasso " + (index + 1) + ".*Fine");
  expect(() => expandRoute(p.score)).toThrow(reason);
  expect(() => prepareStudy(p, {})).toThrow(reason);
  expect(() => midiBytes(p)).toThrow(reason);
  expect(audioPlan(p, { linear:true }).notes.map(n => n.midi)).toEqual([60,61,62,63,64,65,66]);
});

test("M10 · o Fine após a Coda é alcançável e interrompe o último trecho", () => {
  const { p, m } = twoEndings();
  signs(m[0]!, "segno");
  signs(m[3]!, "volta2", "toCoda");
  signs(m[4]!, "ds");
  signs(m[5]!, "coda", "fine");
  const expected = [0,1,2,0,1,3,4,0,1,3,5];
  expect(expandRoute(p.score)).toEqual(expected);
  expect(audioPlan(p, {}).notes.map(n => n.midi)).toEqual(expected.map(i => i + 60));
});
