import { expect, test } from "vitest";

// Os casos artificiais só exercitam a regra. A ferramenta nunca gera participantes.
const module = import.meta.glob<{ evaluate(input: unknown): {
  complete:boolean; weekly:number; improved:number; unaided:number; within90:number;
  segments:Record<string,number>; reasons:string[]; eligible:boolean;
} }>("./piloto.ts", { eager:true })["./piloto.ts"];

function measure(input: unknown) {
  expect(module?.evaluate).toBeTypeOf("function");
  return module!.evaluate(input);
}
function sample() {
  const ids=Array.from({length:4},(_,i)=>i+1);
  const interviews=["D","M","E"].flatMap(id=>ids.map(n=>({code:id+"0"+n,weeks:n===4?3:4})));
  const sessions=["I","D","A"].flatMap(id=>ids.map(n=>({
    code:id+"0"+n,created:true,edited:true,exported:true,help:id==="A" && n<=2,
    firstNoteSeconds:90,helpBeforeNote:false,
    ...(id==="D"?{previousSeconds:100,solanoSeconds:n===4?100:99}:{}),
  })));
  return {interviews,sessions};
}
test("SM-62 entrevistas e uso ficam separados, nenhum caso vira aprovação com amostra vazia ou parcial",()=>{
  expect(measure({interviews:[],sessions:[]})).toMatchObject({complete:false,eligible:false,unaided:0});
  const data=sample();
  data.interviews.pop();
  expect(measure(data)).toMatchObject({complete:false,eligible:false,weekly:3,improved:3,unaided:10});
});
test("SM-62 os limites contam tarefas completas sem ajuda, desempate por tempo menor e 90 s inclusivos",()=>{
  const data=sample();
  const result=measure(data);
  expect(result).toMatchObject({complete:true,eligible:true,weekly:3,improved:3,unaided:10,within90:4,
    segments:{I:4,D:4,A:2},reasons:[]});
  expect(JSON.stringify(result)).not.toContain("I01");
  data.sessions[1]!.firstNoteSeconds = 90.1;
  expect(measure(data)).toMatchObject({eligible:false,within90:3,unaided:10});
  data.sessions[1]!.firstNoteSeconds = 90;
  data.sessions[0]!.helpBeforeNote=true;
  data.sessions[3]!.exported=false;
  data.sessions[4]!.solanoSeconds=101;
  data.interviews[1]!.weeks=3;
  expect(measure(data)).toMatchObject({eligible:false,weekly:2,improved:2,unaided:8,within90:3});
});
test("SM-62 rejeita repetições, tempos inventados para tarefas incompletas e qualquer campo livre",()=>{
  for(const change of [
    {code:"I02"},{code:"P01"},{contact:"não permitido"},{firstNoteSeconds:-1},
    {created:false},{firstNoteSeconds:null},{solanoSeconds:10},{exported:"sim"},
  ]) {
    const data=sample();
    Object.assign(data.sessions[0]!,change);
    expect(()=>measure(data)).toThrow(/registro|campo|tempo|código|tarefa/i);
  }
  const data=sample();
  data.sessions[4]!.previousSeconds=0;
  expect(()=>measure(data)).toThrow();
  const absent=sample();
  Object.assign(absent.sessions[4]!,{firstNoteSeconds:null,edited:false,exported:false,solanoSeconds:null});
  expect(measure(absent)).toMatchObject({eligible:false,improved:2});
});
