import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { PDFDocument } from "pdf-lib";
import { writePdf } from "../../src/workers/export/pdf";

const font = (name: string) => new Uint8Array(readFileSync("tools/documentacao/fontes/"+name+".ttf"));
const source = readFileSync("node_modules/vexflow/build/esm/src/fonts/bravura.js","utf8");
const bytes = source.split("base64,")[1]!.split("'")[0]!;
const resources = {
  music:new Uint8Array(Buffer.from(bytes,"base64")), body:font("inter/Inter_400Regular"),
  title:font("lora/Lora_700Bold"), subtitle:font("lora/Lora_400Regular"),
};
const text = { type:"text", font:"title", size:21, x:40, y:730, value:"Canção de teste" } as const;
const page = { width:612,height:792, items:[
  text,
  { type:"path", d:"M 0 0 L 340 0", matrix:[1,0,0,1,44,640], fill:false, stroke:0.7 } as const,
  { ...text, font:"music", x:52, y:628, value:"\ue050",size:30 } as const,
] };

test("SM-52 grava duas páginas vetoriais com tamanho e fontes da prova", async()=>{
  const bytes = await writePdf("Folha", [page,{...page,width:792,height:612}],resources);
  const doc = await PDFDocument.load(bytes);
  expect(doc.getTitle()).toBe("Folha");
  expect(doc.getPages().map(p=>p.getSize())).toEqual([{width:612,height:792},{width:792,height:612}]);
  expect(doc.getPage(0).node.Resources()?.toString()).toMatch(/Font/);
});

test("SM-52 recusa páginas vazias e glifo indisponível antes de publicar", async()=>{
  await expect(writePdf("Vazio", [],resources)).rejects.toThrow(/página/i);
  await expect(writePdf("Vazio", [{...page,items:[]}],resources)).rejects.toThrow(/vazia/i);
  await expect(writePdf("Falta", [{...page,items:[{...text,value:"\u0378"}]}],resources)).rejects.toThrow(/glifo.*0378.*página 1/i);
});
