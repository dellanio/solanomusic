import { expect, test } from "vitest";
import { readProject, writeProject } from "../../src/core/archive";
import { setHit } from "../../src/core/instruments/kit";
import { ensureVoice } from "../../src/core/voices";
import { createScore, writeAt } from "../../src/web/music";
import { defaults, startAt } from "../../src/web/edit";
import { submitPercussion } from "../../src/web/ensemble/Percussion";
import { stepInput } from "../../src/web/input/midi";

function setup() {
  const p=createScore("Bumbo e chimbal","kit",2);
  const part=p.score.parts[0]!;
  ensureVoice(p,part.id,2);
  const bar=part.measures[0]!;
  bar.startNumber=42;
  const other=bar.voices[1]!;
  writeAt(other,[0,1],[1,2],36);
  const event=other.events[0]!;
  if(event.kind!=="note") throw Error("Faltou o bumbo.");
  setHit(p.instruments[0]!,event,"kick");
  const form=new FormData();
  form.set("hit","pedal");
  return {p,part,pos:startAt(p),form};
}

test("SM-38 · a pausa na voz 1 não autoriza substituir o bumbo escondido na voz 2",()=>{
  const {p,part,pos,form}=setup();
  const original=structuredClone(p);
  expect(()=>stepInput(p,pos,[0x99,44,96],defaults)).toThrow(/ocupada/);
  for(const approval of ["","obsoleto"]) {
    if(approval) form.set("replaceHit",approval);
    expect(()=>submitPercussion(p,part.id,pos,defaults,form)).toThrow(/compasso 42.*voz 2/i);
    expect(p).toEqual(original);
  }
  form.set("hit","snare");
  submitPercussion(p,part.id,pos,defaults,form);
  const voices=part.measures[0]!.voices;
  expect(voices[0]!.events[0]).toMatchObject({hit:"snare",midi:38});
  expect(voices[1]).toEqual(original.score.parts[0]!.measures[0]!.voices[1]);
});

test("SM-38 · nunca trocar o ataque de um golpe sustentado a partir de outro tempo",()=>{
  const {p,part,pos,form}=setup();
  pos.start=[1,4];
  const original=structuredClone(p);
  expect(()=>submitPercussion(p,part.id,pos,defaults,form)).toThrow(/início.*golpe/i);
  expect(p).toEqual(original);
});

test.each([5,8])("SM-38 · guardar a voz %i no mapa, reabrir e usar no teclado e no painel",async number=>{
  const {p,part,pos,form}=setup();
  form.set("hitAction","edit");
  for (const [key,value] of Object.entries({hitName:"Chimbal de pedal",hitLine:"1",hitHead:"X",hitMidi:"44",
    hitInput:"44",hitVoice:String(number),hitStem:"down"})) form.set(key,value);
  submitPercussion(p,part.id,pos,defaults,form);
  const reopened=await readProject(await writeProject(p));
  if (reopened.status!=="ok") throw Error("Não reabriu a bateria.");
  const work=reopened.project;
  const bars=work.score.parts[0]!.measures;
  expect(bars[0]!.voices).toHaveLength(number);
  form.set("hitAction","insert");
  const next=submitPercussion(work,part.id,pos,defaults,form);
  expect(next.voiceId).toBe(bars[0]!.voices[number-1]!.id);
  stepInput(work,{...pos,start:[1,4]},[0x99,44,96],defaults);
  expect(bars[0]!.voices[number-1]!.events.slice(0,2)).toMatchObject([
    {hit:"pedal",midi:44,start:[0,1]}, {hit:"pedal",midi:44,start:[1,4]},
  ]);
  expect(bars[0]!.voices[1]!.events[0]).toMatchObject({hit:"kick",midi:36});
  expect(bars[1]!.voices[number-1]!.events[0]).toMatchObject({kind:"rest"});
});
