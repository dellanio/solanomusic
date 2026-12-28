import { expect,test } from "vitest";
import { glyphMap } from "../../tools/qa/proof-glyphs";
import ranges from "../../src/layout/printable.json";
import { missingGlyphs } from "../../src/layout/glyphs";

test("SM-52 · a prova usa os mesmos glifos das três fontes impressas",()=>{
  expect(ranges).toEqual(glyphMap());
  expect(missingGlyphs("Música · são ♭♯♮ ♩♪ 𝄪𝄫 rá‿i \ue050","body")).toEqual([]);
  expect(missingGlyphs("🧭Á🧭\u0378","title")).toEqual(["U+1F9ED","U+0378"]);
  expect(missingGlyphs("É\uf8fe","body")).toEqual(["U+F8FE"]);
});
