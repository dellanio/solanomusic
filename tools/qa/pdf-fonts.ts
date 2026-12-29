// Módulo do Vite executado somente pelo Node. O worker recebe dados
// numéricos e contornos, sem o analisador nem o arquivo completo de Bravura.
import { createHash } from "node:crypto";
import { lstatSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { deflateSync } from "node:zlib";
import type { Plugin } from "vite";
import type { Font } from "@pdf-lib/fontkit";

const virtual = "virtual:solano-pdf-fonts";
const ttf = {
  body: "tools/documentacao/fontes/inter/Inter_400Regular.ttf",
  title: "tools/documentacao/fontes/lora/Lora_700Bold.ttf",
  subtitle: "tools/documentacao/fontes/lora/Lora_400Regular.ttf",
};
const symbols = "node_modules/vexflow/build/esm/src/fonts/bravura.js";
const sha = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");

// Edição UMD reproduzida na prova de origem. Só carregar o módulo depois
// de conferir os bytes. As divergências da edição npm continuam registradas.
const tool = "d60739f02b41b636ee0cc2fb79ba589958144f9240e585dbc19e6a3b08d82825";
const expected = {
  "title": "7d74015e950c2fb66519c7295b8155621d22200ae2ca2a4c6b43ce3c490cac87",
  "subtitle": "7ed00e7c9cdf16ab7e2fd2361fe45d4f0b61263cd60aae398b27b7ee08108827",
  "body": "a414b48aa577ef2c62ebb135341ddeef33ee26a4f5dc9f787f93c1aab08ebb50",
  "music": "5c25278c208ca455dc7c3c0c95d833e134aca6d740a023767af50d0dfa06ef82"
};

function text(font: Font) {
  if (font.cff || !(font.unitsPerEm > 0)) throw new Error("Esperava uma fonte TrueType.");
  const { minX, minY, maxX, maxY } = font.bbox;
  const rows = [];
  for (const point of font.characterSet) {
    const { id, advanceWidth } = font.glyphForCodePoint(point);
    if (!id) continue;
    // O exportador trata cada escalar NFC separadamente. Preservar
    // eventuais substituições do desenho também para um só caractere.
    const glyphs = font.layout(String.fromCodePoint(point)).glyphs;
    const same = glyphs.length === 1 && glyphs[0]!.id === id && glyphs[0]!.advanceWidth === advanceWidth;
    rows.push(same ? [point, id, advanceWidth] :
      [point, id, advanceWidth, glyphs.map(g => [g.id, g.advanceWidth])]);
  }
  return {
    rows, unitsPerEm: font.unitsPerEm, postscriptName: font.postscriptName,
    ascent: font.ascent, descent: font.descent, capHeight: font.capHeight, xHeight: font.xHeight,
    italicAngle: font.italicAngle, bbox: { minX, minY, maxX, maxY },
    post: { isFixedPitch: !!font.post.isFixedPitch },
    head: { macStyle: { italic: !!font.head.macStyle.italic } },
    "OS/2": { sFamilyClass: font["OS/2"]?.sFamilyClass ?? 0 },
  };
}

function music(font: Font) {
  const rows = [];
  for (const point of font.characterSet) {
    const glyph = font.glyphForCodePoint(point);
    if (!glyph.id) continue;
    const path = glyph.path.toSVG();
    if (path) rows.push([point, glyph.advanceWidth, path]);
  }
  if (!rows.length || !(font.unitsPerEm > 0)) throw new Error("Bravura sem contornos.");
  return { unitsPerEm: font.unitsPerEm, rows };
}

// A prova independente só admite o resultado exato da revisão de referência.
// Não interpretar JSON ou carregar um analisador alternativo no editor.
const tableHash = "35df2dfdfd2936c108ed4b3e9fbb1d435ff5dfbab23ac29a023d5f2306f10a41";
function tablePath() {
  const prepared = "build/fontes/tabela-pdf.json";
  return process.env.SM61_TABELA_PDF ??
    (lstatSync(prepared, { throwIfNoEntry: false }) ? prepared : undefined);
}

export function pack(independent = tablePath()) {
  const base64 = readFileSync(symbols, "utf8").match(/base64,([A-Za-z0-9+/=]+)/)?.[1];
  if (!base64) throw new Error("Bravura indisponível.");
  const files = {
    body: readFileSync(ttf.body), title: readFileSync(ttf.title),
    subtitle: readFileSync(ttf.subtitle), music: Buffer.from(base64, "base64"),
  };
  for (const name of Object.keys(expected) as (keyof typeof expected)[]) {
    if (sha(files[name]) !== expected[name]) throw new Error("Fonte fora da revisão autorizada: " + name);
  }
  if (independent !== undefined) {
    const source = statSync(independent);
    if (!source.isFile() || source.size !== 2483425) throw new Error("Tamanho da tabela de PDF inválido.");
    const raw = readFileSync(independent);
    if (sha(raw) !== tableHash) throw new Error("A tabela de PDF diverge da referência.");
    return deflateSync(raw, { level: 9 }).toString("base64");
  }
  const load = createRequire(import.meta.url);
  const entry = load.resolve("@pdf-lib/fontkit");
  if (sha(readFileSync(entry)) !== tool) throw new Error("Reveja a origem do analisador de fontes.");
  const { create } = load(entry) as { create(bytes: Uint8Array): Font };
  const table = {
    hashes: expected, music: music(create(Uint8Array.from(files.music))),
    body: text(create(Uint8Array.from(files.body))), title: text(create(Uint8Array.from(files.title))),
    subtitle: text(create(Uint8Array.from(files.subtitle))),
  };
  const raw = Buffer.from(JSON.stringify(table));
  if (sha(raw) !== tableHash) throw new Error("A tabela local de PDF diverge da referência.");
  return deflateSync(raw, { level: 9 }).toString("base64");
}

export function pdfFonts(): Plugin {
  return {
    name: "solano-metricas-pdf",
    resolveId(id) {
      if (id === virtual) return "\0" + virtual;
    },
    load(id) {
      if (id !== "\0" + virtual) return;
      for (const file of [symbols, ...Object.values(ttf)]) this.addWatchFile(resolve(file));
      const table = tablePath();
      if (table !== undefined) this.addWatchFile(resolve(table));
      return "export default " + JSON.stringify(pack(table)) + ";";
    },
  };
}
