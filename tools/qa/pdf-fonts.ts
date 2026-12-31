// Módulo do Vite executado somente pelo Node. O worker recebe dados
// numéricos e contornos, sem o analisador nem o arquivo completo de Bravura.
import { createHash } from "node:crypto";
import { lstatSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { brotliDecompressSync, deflateSync } from "node:zlib";
import type { Plugin } from "vite";

const virtual = "virtual:solano-pdf-fonts";
const ttf = {
  body: "tools/documentacao/fontes/inter/Inter_400Regular.ttf",
  title: "tools/documentacao/fontes/lora/Lora_700Bold.ttf",
  subtitle: "tools/documentacao/fontes/lora/Lora_400Regular.ttf",
};
const symbols = "node_modules/vexflow/build/esm/src/fonts/bravura.js";
const sha = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");

const expected = {
  "title": "7d74015e950c2fb66519c7295b8155621d22200ae2ca2a4c6b43ce3c490cac87",
  "subtitle": "7ed00e7c9cdf16ab7e2fd2361fe45d4f0b61263cd60aae398b27b7ee08108827",
  "body": "a414b48aa577ef2c62ebb135341ddeef33ee26a4f5dc9f787f93c1aab08ebb50",
  "music": "5c25278c208ca455dc7c3c0c95d833e134aca6d740a023767af50d0dfa06ef82"
};

// A prova independente só admite o resultado exato da revisão de referência.
// Não interpretar JSON ou carregar um analisador alternativo no editor.
const tableHash = "35df2dfdfd2936c108ed4b3e9fbb1d435ff5dfbab23ac29a023d5f2306f10a41";
export const bundled = "tools/qa/tabela-pdf.br";
function tablePath() {
  const prepared = "build/fontes/tabela-pdf.json";
  return process.env.SM61_TABELA_PDF ??
    (lstatSync(prepared, { throwIfNoEntry: false }) ? prepared : bundled);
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
  const source = statSync(independent);
  const compressed = independent === bundled;
  if (!source.isFile() || source.size !== (compressed ? 713284 : 2483425))
    throw new Error("Tamanho da tabela de PDF inválido.");
  const bytes = readFileSync(independent);
  const raw = compressed ? brotliDecompressSync(bytes, { maxOutputLength: 2483425 }) : bytes;
  if (raw.length !== 2483425 || sha(raw) !== tableHash)
    throw new Error("A tabela de PDF diverge da referência.");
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
      this.addWatchFile(resolve(table));
      return "export default " + JSON.stringify(pack(table)) + ";";
    },
  };
}
