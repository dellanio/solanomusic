import { expect, test } from "vitest";
import { parseProject, type Project } from "../../src/core/archive";
import { defaults, startAt, type Input, type Position } from "../../src/web/edit";
import { createScore, writeAt } from "../../src/web/music";

type Press = Pick<KeyboardEvent, "key" | "shiftKey" | "ctrlKey" | "metaKey" | "altKey" | "repeat" | "isComposing">;
type API = {
  writingKey: (e: Press, input: Input) => { kind: string; input?: Input; letter?: string; chord?: boolean } | undefined;
  suggestedPitch: (p: Project, pos: Position, letter: string, offset: number) => number;
  addWrittenPitch: (p: Project, pos: Position, letter: string, offset: number) => Position;
};
const module = import.meta.glob<API>("../../src/web/input/writing.ts", { eager: true })["../../src/web/input/writing.ts"];
function api() {
  expect(module?.writingKey).toBeTypeOf("function");
  return module!;
}
const press = (key: string, options: Partial<Press> = {}): Press => ({
  key, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, repeat: false, isComposing: false, ...options,
});

test("SM-10 · N, Esc, figuras, pausa e ponto só alteram a ferramenta de escrita", () => {
  const { writingKey } = api();
  const state = { ...defaults, dots: 1, rest: true };
  expect(writingKey(press("n"),state)).toEqual({kind:"write"});
  expect(writingKey(press("Escape"),state)).toEqual({kind:"select"});
  for (let i = 1; i <= 7; i++)
    expect(writingKey(press(String(i)),state)).toEqual({kind:"figure",input:{...state,unit:2 ** (i-1)}});
  expect(writingKey(press("r"),state)).toEqual({kind:"figure",input:{...state,rest:false}});
  expect(writingKey(press("."),state)).toEqual({kind:"figure",input:{...state,dots:0}});
  expect(writingKey(press("."),defaults)).toEqual({kind:"figure",input:{...defaults,dots:1}});
  expect(state).toEqual({unit:4,dots:1,rest:true});
});

test("SM-10 · letras com e sem Shift não competem com atalhos da paleta, comandos ou composição de texto", () => {
  const { writingKey } = api();
  for (const letter of "abcdefg") {
    expect(writingKey(press(letter),defaults)).toEqual({kind:"pitch",letter,chord:false});
    expect(writingKey(press(letter.toUpperCase(),{shiftKey:true}),defaults)).toEqual({kind:"pitch",letter,chord:true});
  }
  for (const key of ["0","8","?"," ","Enter","ArrowRight","Backspace","^"])
    expect(writingKey(press(key),defaults)).toBeUndefined();
  for (const option of ["ctrlKey","metaKey","altKey","repeat","isComposing"])
    for (const key of ["1","3","n","r",".","c","g"]) expect(writingKey(press(key,{[option]:true}),defaults)).toBeUndefined();
});

test("SM-10 · a prévia usa Mi4 sem histórico e a nota anterior da mesma voz quando há contexto", () => {
  const { suggestedPitch } = api();
  const p = createScore("Oitavas", "flute", 2);
  expect(suggestedPitch(p,startAt(p),"e",0)).toBe(64);
  const [a,b] = p.score.parts[0]!.measures;
  writeAt(a!.voices[0]!, [3,4], [1,4], 71);
  writeAt(a!.voices[1]!, [3,4], [1,4], 48);
  const pos = { ...startAt(p), voiceId: b!.voices[0]!.id };
  const before = structuredClone(p);
  expect(suggestedPitch(p,pos,"c",0)).toBe(72);
  expect(suggestedPitch(p,{...pos,voiceId:b!.voices[1]!.id},"c",0)).toBe(48);
  expect(() => suggestedPitch(p,pos,"h",0)).toThrow(/letra|nota|altura/i);
  expect(p).toEqual(before);
});

test("SM-10 · Shift+F no clarinete em Si bemol inclui o Fá sustenido escrito e soa Mi sem mudar a primeira nota", () => {
  const { suggestedPitch, addWrittenPitch } = api();
  const p = createScore("Leitura", "clarinet", 1);
  const bar = p.score.parts[0]!.measures[0]!;
  bar.key = "C";
  const id = writeAt(bar.voices[0]!,[0,1],[1,4],60);
  const pos = startAt(p);
  const before = structuredClone(p);
  expect(suggestedPitch(p,pos,"f",2)).toBe(66);
  expect(suggestedPitch(p,pos,"f",0)).toBe(65);
  expect(addWrittenPitch(p,pos,"f",2)).toEqual({...pos,ids:[id]});
  Object.assign(before.score.parts[0]!.measures[0]!.voices[0]!.events[0]!,{extra:[64]});
  expect(p).toEqual(before);
  expect(() => addWrittenPitch(p,pos,"F",2)).toThrow(/já|outra altura/i);
  expect(() => addWrittenPitch(p,pos,"d",2)).toThrow(/já|outra altura/i);
  expect(p).toEqual(before);
});

test("SM-10 · o acorde usa outra corda, mantém a digitação e não se cria em pausa, golpe ou fora da faixa MIDI", () => {
  const { addWrittenPitch } = api();
  const p = createScore("Digitação", "guitar", 1);
  const v = p.score.parts[0]!.measures[0]!.voices[0]!;
  writeAt(v,[0,1],[1,4],64);
  Object.assign(v.events[0]!,{tab:{string:1,fret:0}});
  addWrittenPitch(p,startAt(p),"g",12);
  expect(parseProject(p).score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({
    midi:64,tab:{string:1,fret:0},extra:[67],extraTabs:[{string:2,fret:8}],
  });
  for (const key of ["flute","kit","piano"]) {
    const q = createScore("Limites",key,1);
    if (key !== "flute") writeAt(q.score.parts[0]!.measures[0]!.voices[0]!,[0,1],[1,4],key === "kit" ? 42 : 127);
    const saved = structuredClone(q);
    expect(() => addWrittenPitch(q,startAt(q),"a",0)).toThrow(/nota|percussão|altura|MIDI/i);
    expect(q).toEqual(saved);
  }
});
