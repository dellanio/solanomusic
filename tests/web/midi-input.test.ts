import { expect, test } from "vitest";
import { createScore, locate } from "../../src/web/music";
import { startAt } from "../../src/web/edit";
const api = import.meta.glob<Record<string, any>>("../../src/web/input/*.ts", {eager:true})["../../src/web/input/midi.ts"];

test("SM-39 somente o ataque escreve a nota MIDI real com a duração escolhida", () => {
  const p = createScore("Entrada", "clarinet", 2);
  const pos = startAt(p);
  const next = api?.stepInput(p, pos, [0x91,60,100], {unit:8,dots:0,rest:false});
  expect(next?.start).toEqual([1,8]);
  expect(locate(p,pos.voiceId,pos.start).e).toMatchObject({midi:60,duration:[1,8]});
  const snapshot = JSON.stringify(p);
  for (const msg of [[0x81,60,100],[0x91,60,0],[0xb0,60,90],[0x90,128,85],[0x90,60]]) {
    expect(api?.stepInput(p,next,msg,{unit:8,dots:0,rest:false})).toBeUndefined();
    expect(JSON.stringify(p)).toBe(snapshot);
  }
});

test("SM-39 a última nota do compasso avança na mesma pauta e voz", () => {
  const p = createScore("Dueto", ["flute","clarinet"], 2);
  const [a,b] = p.score.parts[1]!.measures;
  const pos = {voiceId:a!.voices[1]!.id,start:[3,4] as const,ids:[]};
  const next = api?.stepInput(p,pos,[0x90,60,99],{unit:4,dots:0,rest:false});
  expect(next).toEqual({voiceId:b!.voices[1]!.id,start:[0,1],ids:[]});
});

test("SM-39 permissão negada mantém a entrada local e informa a alternativa", async () => {
  const available = async () => { throw new DOMException("denied","NotAllowedError"); };
  await expect(api?.connectMidi?.(available,()=>{}) ?? Promise.resolve()).rejects.toThrow(/teclado virtual/i);
});
