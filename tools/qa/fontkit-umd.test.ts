import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import source from "./pako.json";
import { verifyUmd } from "./fontkit-umd.mjs";

const pkg = "node_modules/pako/";
const graph = JSON.parse(readFileSync("docs/qa/medicoes/origem-52264839131/fontkit-auditoria.json", "utf8")).inventory;
const esm = readFileSync("tools/qa/historico/node_modules/@pdf-lib/fontkit/dist/fontkit.es.js");
const bundle = readFileSync("tools/qa/historico/node_modules/@pdf-lib/fontkit/dist/fontkit.umd.js");
const blob = (bytes: Buffer) => createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex");

// Controle local de comparação. O observador real é exercitado só no contêiner.
function control() {
  const umd = structuredClone(graph);
  umd.external = [];
  const entry = {
    name: "pako", version: "1.0.11", license: "(MIT AND Zlib)", notices: ["LICENSE"],
    modules: Object.keys(source.blobs), blobs: { ...source.blobs },
  };
  umd.packages.push(entry);
  return { entry, umd };
}

test("SM-61 o kit preserva o MIT e cada cabeçalho Zlib dos módulos de pako", () => {
  const notes = readFileSync("tools/qa/licenses/fontkit.txt", "utf8");
  const license = readFileSync(pkg + "LICENSE");
  expect(blob(license)).toBe(source.licenseBlob);
  expect(notes).toContain("pako · 1.0.11 · (MIT AND Zlib) · nodeca/pako");
  expect(notes).toContain("https://github.com/nodeca/pako/blob/" + source.revision + "/LICENSE");
  expect(notes).toContain(license.toString().trim());
  for (const [name, sha] of Object.entries(source.blobs)) {
    const bytes = readFileSync(pkg + name);
    expect(blob(bytes), name).toBe(sha);
    if (!name.startsWith("lib/zlib/")) continue;
    const header = bytes.toString().match(/\/\/ \(C\)[^\n]*(?:\r?\n\/\/[^\n]*)+/)?.[0];
    expect(header, name).toContain("This notice may not be removed");
    expect(notes, name).toContain(header!);
  }
});

test("SM-61 a saída UMD incorpora pako e preserva os 99 módulos comuns", () => {
  const { umd } = control();
  expect(verifyUmd(umd, bundle, graph, esm)).toMatchObject({ shared: 99, added: 16, external: [] });
});

test("SM-61 a prova UMD também exige o inventário ES e os bytes ES da mesma compilação", () => {
  const { umd } = control();
  const changed = structuredClone(graph);
  changed.packages.shift();
  expect(() => verifyUmd(umd, bundle, changed, esm)).toThrow(/inventário ES/);
  expect(() => verifyUmd(umd, bundle, graph, esm.subarray(1))).toThrow(/bytes.*ES/);
});

test("SM-61 o inventário UMD rejeita dependências novas, módulos ausentes ou trocados e alterações no arquivo final", () => {
  const { umd, entry } = control();
  expect(() => verifyUmd(umd, bundle.subarray(1), graph, esm)).toThrow(/bytes/);
  umd.external.push("pako");
  expect(() => verifyUmd(umd, bundle, graph, esm)).toThrow(/extern/);
  umd.external = [];
  umd.packages.unshift(entry);
  expect(() => verifyUmd(umd, bundle, graph, esm)).toThrow(/pako/);
  umd.packages.shift();
  entry.blobs["index.js"] = source.licenseBlob;
  expect(() => verifyUmd(umd, bundle, graph, esm)).toThrow(/pako/);
  entry.blobs["index.js"] = source.blobs["index.js"];
  umd.packages.shift();
  expect(() => verifyUmd(umd, bundle, graph, esm)).toThrow(/comuns/);
});
