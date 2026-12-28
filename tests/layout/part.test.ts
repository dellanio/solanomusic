import { expect, test } from "vitest";
import { createScore, writeAt } from "../../src/web/music";
import { readProject, writeProject, parseProject } from "../../src/core/archive";

const api = import.meta.glob<Record<string, any>>("../../src/layout/*.ts", {eager:true})["../../src/layout/part.ts"];

test("M06 alterações na parte refletem na grade, as quebras e a diagramação são locais", async () => {
  const p = createScore("Prova",["flute","clarinet","piano"]);
  const part = p.score.parts[1]!, id = part.id;
  const bar = part.measures[2]!.id;
  const view = api?.partView(p,id);
  expect(view?.score.parts).toEqual([part]);
  writeAt(view.score.parts[0].measures[0].voices[0],[0,1],[1,4],60);
  api!.applyOverride(p,id,{pageBreaks:[bar],columns:7});
  expect(p.score.parts[1]!.measures[0]!.voices[0]!.events[0]).toMatchObject({midi:60});
  expect(api!.pagePlan(p,4,id)).toHaveLength(2);
  expect(api!.pagePlan(p,4)).toHaveLength(1);
  const first = api!.pagePlan(p,4,id)[0][0];
  expect(first.staves[0].measures[0].key).toBe("D");
  expect(first.measures).toHaveLength(2);
  expect(api!.partView(p,p.score.parts[2]!.id).score.parts[0].staves).toHaveLength(1);
  expect(await readProject(await writeProject(p))).toEqual({status:"ok",project:p});
  api!.applyOverride(p,id,null);
  expect(api!.pagePlan(p,4,id)).toHaveLength(1);
  expect(part.measures[0]!.voices[0]!.events[0]).toMatchObject({midi:60});
});

test("SM-50 rejeita quebras órfãs, de outra parte e posições sem dono", () => {
  const p = createScore("Grade",["flute","clarinet"]);
  expect(() => parseProject({...p,layouts:{...p.layouts,overrides:[{partId:"fantasma",columns:0}]}})).toThrow();
  expect(() => api?.applyOverride(p,p.score.parts[1]!.id,{systemBreaks:[p.score.parts[0]!.measures[1]!.id]})).toThrow(/quebra/i);
});

test("SM-50 as 4 linhas da folha de aula continuam na mesma página e a mão esquerda acompanha a direita", () => {
  const p = createScore("Piano", "piano", 16);
  const pages = api?.pagePlan(p,4);
  expect(pages?.[0][0].staves).toHaveLength(2);
  expect(pages.flat().flatMap((row:any)=>row.measures)).toHaveLength(16);
  const single = createScore("Folha","flute",8);
  single.layouts.breaks=single.score.parts[0]!.measures.filter((_,i)=>i%2===0).map(m=>m.id);
  expect(api!.pagePlan(single,4)).toHaveLength(1);
});
