import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import type { Font } from "@pdf-lib/fontkit";

/** Catálogo pequeno para a prova no editor. Só o caminho de desenvolvimento lê os arquivos. */
export function glyphMap() {
  const load=createRequire(import.meta.url);
  const entry=load.resolve("@pdf-lib/fontkit");
  const sha=createHash("sha256").update(readFileSync(entry)).digest("hex");
  if (sha!=="d60739f02b41b636ee0cc2fb79ba589958144f9240e585dbc19e6a3b08d82825")
    throw new Error("Reveja a origem do analisador de fontes.");
  const {create}=load(entry) as {create:(bytes:Uint8Array)=>Font};
  const base="tools/documentacao/fontes/";
  const symbols=readFileSync("node_modules/vexflow/build/esm/src/fonts/bravura.js","utf8");
  const bytes=symbols.match(/base64,([A-Za-z0-9+/=]+)/)?.[1];
  if (!bytes) throw new Error("Bravura indisponível.");
  function ranges(font:Font, outlines=false) {
    const result:number[][]=[];
    for(const cp of [...font.characterSet].sort((a,b)=>a-b)) {
      const glyph=font.glyphForCodePoint(cp);
      if(!glyph.id || outlines && !glyph.path.toSVG()) continue;
      const last=result.at(-1);
      if(last && last[1]===cp-1) last[1]=cp;
      else result.push([cp,cp]);
    }
    return result;
  }
  return {
    body:ranges(create(readFileSync(base+"inter/Inter_400Regular.ttf"))),
    title:ranges(create(readFileSync(base+"lora/Lora_700Bold.ttf"))),
    subtitle:ranges(create(readFileSync(base+"lora/Lora_400Regular.ttf"))),
    music:ranges(create(Buffer.from(bytes,"base64")),true),
  };
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url)
  writeFileSync("src/layout/printable.json",JSON.stringify(glyphMap())+"\n");
