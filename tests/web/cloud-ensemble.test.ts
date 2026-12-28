import {test,expect,vi} from "vitest";
import {CloudApi,patchSummary} from "../../src/web/cloud/client";
import {createScore,writeAt} from "../../src/web/music";

test("I03 e I11 conta reabre o conjunto e mostra diferenças na mão esquerda",async()=>{
  const a=createScore("Conjunto",["flute","clarinet","piano"],4);
  const b=structuredClone(a);
  const lower=b.score.parts[2]!.staves![0]!.measures;
  writeAt(lower[2]!.voices[0]!,[0,1],[1,4],45);
  vi.stubGlobal("fetch",async()=>Response.json({revision:18,updated:1,project:b}));
  try {
    const api=new CloudApi("https://example.test",async()=>"teste");
    expect((await api.read(b.score.id,18)).project).toEqual(b);
    expect(patchSummary(a,b)).toMatch(/compassos 3/);
    expect(patchSummary(a,b)).toMatch(/Piano/);
  } finally {vi.unstubAllGlobals();}
});
