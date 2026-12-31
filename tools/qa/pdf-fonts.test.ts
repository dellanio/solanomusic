import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } from "pdf-lib";
import { expect, test } from "vitest";
import { writePdf, type PageProof, type Typeface } from "../../src/workers/export/pdf";
import * as audit from "./licenses";

const read = (path: string) => readFileSync(path, "utf8");
const binary = (file: string) => Uint8Array.from(readFileSync("tools/documentacao/fontes/" + file + ".ttf"));
const hash = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const raw = read("node_modules/vexflow/build/esm/src/fonts/bravura.js");
const resources = {
  title: binary("lora/Lora_700Bold"), subtitle: binary("lora/Lora_400Regular"),
  body: binary("inter/Inter_400Regular"),
  music: Uint8Array.from(Buffer.from(raw.match(/base64,([A-Za-z0-9+/=]+)/)![1], "base64")),
};
const names = Object.keys(resources) as Typeface[];
const faces = names.filter(id => id !== "music");

function sample(): PageProof {
  const text = (font: Typeface, y: number, size: number, value: string) =>
    ({ type: "text", font, x: 64, y, size, value } as const);
  return {
    width: 595.276, height: 841.89, items: [
      text("title", 762, 24, "Canção de São Luís"),
      text("subtitle", 728, 15, "Órgão, flauta e clarinete"),
      text("body", 685, 13, "Ação, café, avô, coração e mão. 0123456789"),
      text("body", 655, 13, "Elisa\u0303o entre sílabas"),
      ...Array.from({ length: 5 }, (_, n) => ({
        type: "path", d: "M0 0 L465 0", matrix: [1,0,0,1,64,542+n*10] as const, fill: false, stroke: .6,
      } as const)),
      text("music", 552, 40, "\ue050\ue0a4\ue260\ue261\ue262\ue062"),
      text("body", 503, 16, "Dó ♯ ré ♭ mi ♮"),
    ],
  };
}

test("SM-61 a instalação e o lock do editor excluem o analisador inclusive no desenvolvimento", () => {
  const lock = JSON.parse(read("package-lock.json")).packages;
  for (const pkg of [JSON.parse(read("package.json")), lock[""]]) {
    expect(pkg.dependencies["@pdf-lib/fontkit"]).toBeUndefined();
    expect(pkg.devDependencies["@pdf-lib/fontkit"]).toBeUndefined();
  }
  expect(Object.keys(lock).filter(k => k.endsWith("node_modules/@pdf-lib/fontkit"))).toEqual([]);
  expect(read("tools/qa/licenses-server.tsv")).not.toContain("node_modules/@pdf-lib/fontkit\t");
});

test("SM-61 a página e o worker rejeitam a biblioteca de análise nas duas entradas", () => {
  for (const bundle of ["fontkit.es.js", "fontkit.umd.js"]) {
    expect(() => audit.reviewModule("/app/node_modules/@pdf-lib/fontkit/dist/" + bundle))
      .toThrow(/desenvolvimento|distribuição|inventário/i);
  }
  expect(audit.notices()).not.toContain("@pdf-lib/fontkit@");
  for (const source of ["src/web/export/pdf.worker.ts", "src/workers/export/pdf.ts"]) {
    expect(read(source)).not.toMatch(/@pdf-lib\/fontkit|fonts\/bravura\.js\?raw/);
  }
});

test("SM-61 a página A4 usa as três fontes TTF inteiras e mantém Bravura em contornos", async () => {
  const bytes = await writePdf("Comparação tipográfica", [sample()], resources);
  mkdirSync("build/qa/fontes", { recursive: true });
  writeFileSync("build/qa/fontes/ensaio.pdf", bytes);
  const input = Object.fromEntries(names.map(name => [name, hash(resources[name])]));
  console.log("SM61-FONTES", JSON.stringify({ input, bytes: bytes.length }));
  expect(input).toEqual(JSON.parse(read("tools/qa/pdf-reference.json")).input);
  const doc = await PDFDocument.load(bytes);
  const actual: string[] = [];
  for (const [, entry] of doc.context.enumerateIndirectObjects()) {
    if (!(entry instanceof PDFRawStream)) continue;
    if (entry.dict.get(PDFName.of("Subtype")) === PDFName.of("Image")) throw new Error("Página rasterizada.");
    actual.push(hash(decodePDFRawStream(entry).decode()));
  }
  expect(actual).not.toContain(input.music);
  expect(actual.filter(value => Object.values(input).includes(value)).sort())
    .toEqual(faces.map(id => input[id]).sort());
});

test("SM-61 rejeita uma TTF trocada mesmo que contenha os caracteres pedidos", async () => {
  await expect(writePdf("Controle", [sample()], { ...resources, title: resources.subtitle }).then(file => file.length))
    .rejects.toThrow(/fonte|integridade/i);
});

test("SM-61 recusa Bravura divergente e conserva o diagnóstico de glifo ausente", async () => {
  const altered = resources.music.slice();
  altered[altered.length - 1] ^= 1;
  await expect(writePdf("Controle", [sample()], { ...resources, music: altered }).then(file => file.length))
    .rejects.toThrow(/fonte|integridade|Bravura/i);
  const page = sample();
  page.items.push({ type: "text", font: "music", x: 40, y: 380, size: 15, value: "\u0378" });
  await expect(writePdf("Controle", [sample(), page], resources).then(file => file.length)).rejects.toThrow(/0378.*página 2/i);
});
