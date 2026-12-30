import { expect, test } from "vitest";
import { reference } from "../../tests/workers/audio/sample";
import { compareCopies, assessVersion, type Trial } from "./legacy";

test("SM-44 detecta desaparecimento de letra e articulação sem mudança de contagem de notas",()=>{
  const original=reference(2);
  const first=original.score.parts[0]!.measures[0]!.voices[0]!.events[0]!;
  if(first.kind!=="note") throw new Error("Falta a primeira nota");
  first.lyrics=["Luz"];
  first.marks=["accent"];
  const altered=structuredClone(original);
  altered.score.parts[0]!.measures[0]!.voices[0]!.events[0]={
    id:"outra",kind:"note",start:[0,1],duration:[1,1],midi:60,
  };
  const diff=compareCopies(original,altered);
  expect(diff.equal).toBe(false);
  expect(diff.bars).toEqual([{part:1,staff:1,measure:1}]);
  expect(JSON.stringify(diff)).not.toContain("Luz");
});

test("SM-45 confere 200, 201 e o último compasso por pauta e voz",()=>{
  const original=reference(207);
  const altered=structuredClone(original);
  const bars=altered.score.parts[1]!.measures;
  const note=bars[199]!.voices[0]!.events[0]!;
  if(note.kind!=="note") throw new Error("Falta a nota de controle");
  note.midi++;
  const extra=structuredClone(bars[200]!.voices[0]!);
  extra.id="extra"; extra.events[0]!.id="outra";
  bars[200]!.voices.push(extra);
  bars[206]!.voices[0]!.events=[{id:"pausa",kind:"rest",start:[0,1],duration:[1,1]}];
  expect(compareCopies(original,original).equal).toBe(true);
  const result=compareCopies(original,altered);
  expect(result.bars).toEqual([200,201,207].map(measure=>({part:2,staff:1,measure})));
  expect(result.source[1]).toMatchObject({measures:207,voices:1,notes:207});
  expect(result.copy[1]).toMatchObject({measures:207,voices:2,notes:207});
});

test("SM-44 e SM-45 exigem referências distintas da mesma versão e impedem aprovação automática",()=>{
  const items=Array.from({length:20},(_,i):Trial=>({
    kind:"enc",version:"teste",control:"c"+i,authorized:true,reference:true,equal:true,
    reviewed:true,covered:["curta","longa","coro","cifras","repetições","vozes","transposição","percussão",
      "letra","articulação","quiáltera aninhada"],
  }));
  expect(assessVersion("enc","teste",items)).toMatchObject({readyForReview:true,enabled:false});
  expect(assessVersion("enc","desconhecida",items)).toMatchObject({readyForReview:false});
  const padded = items.map(item=>({...item}));
  padded[19]!.control=" c0 ";
  expect(assessVersion("enc","teste",padded)).toMatchObject({distinct:19,readyForReview:false});
  const finale=items.map((item):Trial=>({...item,kind:"musx",
    covered:[...item.covered.filter(tag=>tag!=="letra"),"200","201","último"]}));
  expect(assessVersion("musx","teste",finale)).toMatchObject({missing:["letra"],readyForReview:false});
  finale[0]!.covered.push("letra");
  expect(assessVersion("musx","teste",finale)).toMatchObject({readyForReview:true,enabled:false});
  const omit=items.slice(0,19);
  for(const item of [items[0]!,{...items[19]!,reference:false},{...items[19]!,equal:false},
    {...items[19]!,authorized:false},{...items[19]!,reviewed:false}])
    expect(assessVersion("enc","teste",[...omit,item]).readyForReview).toBe(false);
});

test("SM-44/45 · o resumo não publica códigos privados nem aceita texto como autorização", async () => {
  const { summarizeBatch } = await import("./acervo");
  const record = {control:"privado", authorized:false, reference:true, reviewed:true, equal:true, covered:[]};
  const input = {kind:"enc", version:"versão privada", controls:[record]};
  const summary = summarizeBatch(input);
  expect(summary).toMatchObject({distinct:1, failures:1, readyForReview:false, enabled:false});
  expect(JSON.stringify(summary)).not.toContain("privad");
  expect(() => summarizeBatch({...input,controls:[{...record,authorized:"false"}]})).toThrow();
  expect(() => summarizeBatch({...input,controls:[{...record,version:"outra"}]})).toThrow();
});
