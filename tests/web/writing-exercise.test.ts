import { expect, test } from "vitest";
import { parseProject } from "../../src/core/archive";
import { createScore, writeAt } from "../../src/web/music";
import { addWrittenPitch, suggestedPitch } from "../../src/web/input/writing";

for (const titled of [false,true]) {
  test("SM-10 · a nova atividade começa sem herdar oitava nem armadura da anterior " + (titled ? "com títulos" : "no arquivo legado"), () => {
    const p = createScore("Folha", ["flute","piano"], 4);
    const upper = p.score.parts[0]!.measures;
    const bars = p.score.parts[1]!.staves![0]!.measures;
    p.layouts.breaks = [upper[0]!.id,upper[2]!.id];
    if (titled) p.layouts.blocks = [{id:"a",title:"Tessitura"}, {id:"b",title:"Nova leitura"}];
    bars[0]!.key = "G";
    writeAt(bars[1]!.voices[0]!,[3,4],[1,4],88);
    const pos = {voiceId:bars[2]!.voices[0]!.id, start:[0,1] as const, ids:[]};
    const blank = parseProject(p);
    expect(suggestedPitch(blank,pos,"e",0)).toBe(64);
    expect(suggestedPitch(blank,pos,"f",0)).toBe(65);
    writeAt(bars[2]!.voices[0]!,[0,1],[1,4],60);
    addWrittenPitch(p,pos,"f",0);
    expect(bars[2]!.voices[0]!.events[0]).toMatchObject({midi:60,extra:[65]});
    bars[2]!.key = "G";
    writeAt(bars[2]!.voices[0]!,[3,4],[1,4],76);
    const local = {...pos,voiceId:bars[3]!.voices[0]!.id};
    expect(suggestedPitch(parseProject(p),local,"f",0)).toBe(78);
    p.layouts.overrides = [{pageBreaks:[upper[3]!.id]}];
    expect(suggestedPitch(parseProject(p),local,"f",0)).toBe(78);
  });
}
