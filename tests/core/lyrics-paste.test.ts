import { expect, test } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readProject, writeProject } from "../../src/core/archive";
import { parseScore, type Score, type Voice } from "../../src/core/model";
import { addLyrics, assignLyrics } from "../../src/core/lyrics";
import * as api from "../../src/core/lyrics";
import * as edit from "../../src/web/lyrics/LyricFields";

function duet() {
  const first: Voice = { id: "v1", events: [
    { kind: "note", id: "a", start: [0,1], duration: [1,4], midi: 60, lyric: "Ah" },
    { kind: "rest", id: "pausa", start: [1,4], duration: [1,4], hidden: false },
    { kind: "note", id: "b", start: [1,2], duration: [1,2], midi: 62, marks: ["tie"] },
  ] };
  const second: Voice = { id: "v2", events: [
    { kind: "note", id: "c", start: [0,1], duration: [1,4], midi: 62 },
    { kind: "note", id: "d", start: [1,4], duration: [1,4], midi: 65, marks: ["slur"] },
    { kind: "note", id: "e", start: [1,2], duration: [1,2], midi: 64 },
  ] };
  const other = (id: string): Voice => ({ id, events: [
    { kind: "note", id: "outra-" + id, start: [0,1], duration: [1,1], midi: 55 },
  ] });
  return parseScore({ id: "coro", revision: 8, title: "Vozes", parts: [
    { id: "s", instrumentId: "voz", measures: [
      { id: "m1", meter: [4,4], voices: [other("baixo1"), first] },
      { id: "m2", meter: [4,4], voices: [other("baixo2"), second] },
    ] },
  ] });
}
const line = (score: Score) => score.parts[0]!.measures.map(m => m.voices[1]!);

test("SM-18 o ataque ligado do compasso seguinte é pulado, a expressão preserva o ataque", () => {
  const s = duet();
  const changed = line(addLyrics(s, "v1", "b", 1, "Chu-va _"));
  expect(changed[1]!.events[0]).not.toHaveProperty("lyric");
  expect(changed[1]!.events[1]).toMatchObject({ id: "d", lyric: "va" });
  expect(changed[1]!.events[2]).toMatchObject({ id: "e", lyric: "_" });
  expect(line(addLyrics(s, "v2", "c", 1, "Só"))[1]!.events[1]).toMatchObject({lyric:"Só"});
  const partial = line(s)[1]!.events[0]!;
  Object.assign(partial, { extra: [67] });
  expect(line(addLyrics(s, "v2", "c", 1, "Luz"))[1]!.events[0]).toMatchObject({lyric:"Luz"});
});

test("a prévia mostra âncoras, alteração da sílaba existente e sobras antes de qualquer troca", () => {
  const s = duet(), before = structuredClone(s);
  expect(api.previewLyrics).toBeTypeOf("function");
  const plan = api.previewLyrics(s, "v1", "a", 1, "Ó~ar ma-nhã_ fim já");
  expect(plan.available).toBe(4);
  expect(plan.anchors.map(a => [a.eventId, a.voiceId, a.measure, a.syllable, a.melisma])).toEqual([
    ["a","v1",1,"Ó‿ar",false], ["b","v1",1,"ma-",false],
    ["d","v2",2,"nhã",false], ["e","v2",2,"_",true],
  ]);
  expect(plan.anchors[0]!.previous).toBe("Ah");
  expect(plan.overflow).toEqual(["fim","já"]);
  expect(() => addLyrics(s,"v1","a",1,"Ó~ar ma-nhã_ fim já")).toThrow(/excedentes.*2/i);
  expect(() => api.previewLyrics(s,"baixo1","a",1,"Eu")).toThrow(/voz/);
  expect(s).toEqual(before);
});

test("a estrofe e seu idioma persistem só na voz escolhida com a mesma âncora após repaginar", async () => {
  const s = duet(), before = structuredClone(s);
  const one = api.addLyrics(s, "v1", "a", 1, "No‿ar, lu-a_", "pt-BR");
  const two = api.addLyrics(one, "v1", "a", 2, "D'água o som _", "pt-PT");
  for (const voice of line(two)) expect(voice).toMatchObject({ lyricLanguages: ["pt-BR","pt-PT"] });
  expect(line(two)[0]!.events[0]).toMatchObject({ lyric: "No‿ar,", lyrics: ["No‿ar,","D'água"] });
  expect(two.parts[0]!.measures[1]!.voices[0]).toEqual(before.parts[0]!.measures[1]!.voices[0]);
  const project = { score: two, instruments: [{ id:"voz", name:"Voz", writtenOffset:0 }],
    layouts: { view:"concert", breaks:["m2"] } };
  expect(await readProject(await writeProject(project))).toEqual({ status:"ok", project });
  const changed = api.addLyrics(two, "v2", "e", 2, "Só", "es");
  for (const voice of line(changed)) expect(voice).toMatchObject({ lyricLanguages: ["pt-BR","es"] });
  expect(s).toEqual(before);
});

test("rejeita elisão vazia, hífen perdido e idioma inválido, sem truncar ou deslocar texto", () => {
  const s = duet();
  for (const text of ["-","~água","água~","ma--nhã","a~~b"]) {
    expect(() => assignLyrics(line(s)[0]!,1,text)).toThrow();
  }
  expect(() => api.addLyrics(s, "v1", "a", 1, "Ó", "pt_BR")).toThrow(/idioma/i);
  expect(() => api.addLyrics(s, "v1", "a", 1, "Ó", "a".repeat(36))).toThrow(/idioma/i);
  expect(() => assignLyrics({id:"vazia",events:[]},1,"Voz")).toThrow(/nota|voz/i);
});

test("o formulário está associado à nota selecionada e aplica a mesma distribuição da prévia", () => {
  expect(edit.LyricFields).toBeTypeOf("function");
  const score = duet(), event = line(score)[0]!.events[0]!;
  const html = renderToStaticMarkup(createElement(edit.LyricFields, {score,voiceId:"v1",event}));
  for (const name of ["verse","language","value"]) expect(html).toContain('name="' + name + '"');
  expect(html).toContain('aria-live="polite"');
  expect(html).toContain("Ah");
  const data = new FormData();
  data.set("verse","2"); data.set("language","it"); data.set("value","Ma-re _");
  const after = edit.applyLyrics(score, "v1", "a", data);
  expect(line(after)[0]).toMatchObject({lyricLanguages:[null,"it"]});
  expect(line(after)[0]!.events[0]).toMatchObject({lyrics:["Ah","Ma-"]});
  expect(line(after)[1]!.events[1]).toMatchObject({lyrics:["","_"]});
  data.set("value","Há mais sí-la-bas");
  expect(() => edit.applyLyrics(score,"v1","a",data)).toThrow(/excedentes/i);
});

test("SM-18 a confirmação inclui os rascunhos das outras estrofes e recusa sobra em uma delas",()=>{
  const initial=duet(), before=structuredClone(initial);
  const data=new FormData();
  data.set("verse","2"); data.set("value","Um som _"); data.set("language","pt");
  data.set("verseValue-1","Chu-va _"); data.set("verseLanguage-1","pt-BR");
  const both=edit.applyLyrics(initial,"v1","a",data);
  expect(line(both)[0]).toMatchObject({lyricLanguages:["pt-BR","pt"]});
  expect(line(both)[0]!.events[0]).toMatchObject({lyric:"Chu-",lyrics:["Chu-","Um"]});
  expect(line(both)[1]!.events[1]).toMatchObject({lyrics:["_","_"]});
  const patch=new FormData();
  patch.set("verse","1"); patch.set("value","var");
  const revised=edit.applyLyrics(both,"v1","b",patch);
  expect(line(revised)[0]!.events[2]).toMatchObject({lyric:"var",lyrics:["var","som"]});
  expect(line(revised)[1]).toEqual(line(both)[1]);
  data.set("verseValue-1","A chu-va não cai");
  expect(()=>edit.applyLyrics(initial,"v1","a",data)).toThrow(/estrofe 1.*excedente/i);
  expect(initial).toEqual(before);
});
