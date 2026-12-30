// Verifica a saída UMD sem carregá-la. A auditoria da publicação continua
// separada, inclusive quando os bytes e os módulos abaixo coincidem.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { rebuild } from "./fontkit.mjs";

const read = name => JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8"));
const reference = read("../../docs/qa/medicoes/origem-52264839131/fontkit-auditoria.json");
const source = read("./pako.json");
const file = "dist/fontkit.umd.js";

const esFile = "dist/fontkit.es.js";
function verifyBytes(name, bytes, format) {
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const target = reference.bundles.find(item => item.name === name);
  if (!target.equal || target.sha256 !== sha256 || target.rebuiltSha256 !== sha256)
    throw new Error("Os bytes da saída " + format + " mudaram.");
  return sha256;
}

export function verifyUmd(graph, bytes, es, esBytes) {
  const sha256 = verifyBytes(file, bytes, "UMD");
  const esSha256 = verifyBytes(esFile, esBytes, "ES");
  if (!isDeepStrictEqual(es, reference.inventory))
    throw new Error("O inventário ES mudou nesta compilação.");
  if (!isDeepStrictEqual(graph.external, [])) throw new Error("Importações externas na saída UMD.");
  const added = graph.packages.filter(item => item.name === "pako");
  const expected = {
    name: "pako", version: "1.0.11", license: "(MIT AND Zlib)", notices: ["LICENSE"],
    modules: Object.keys(source.blobs).sort(), blobs: source.blobs,
  };
  if (!isDeepStrictEqual(added, [expected])) throw new Error("Módulos de pako divergentes.");
  const shared = graph.packages.filter(item => item.name !== "pako");
  if (!isDeepStrictEqual(shared, es.packages) || !isDeepStrictEqual(graph.data, es.data) ||
      graph.source !== es.source || !Number.isSafeInteger(graph.virtual) || graph.virtual < 0)
    throw new Error("Inventários comuns ES e UMD divergentes.");
  return {
    file, sha256, esSha256, shared: shared.reduce((n, item) => n + item.modules.length, 0),
    added: expected.modules.length, external: graph.external, source: graph.source,
    virtual: graph.virtual, revision: source.revision, package: added[0],
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 4) throw new Error("Informe diretório de origem e ID da imagem.");
  const { umd, inventory, outputs } = rebuild(process.argv[2], process.argv[3]);
  const report = verifyUmd(umd, Buffer.from(outputs[file], "base64"),
    inventory, Buffer.from(outputs[esFile], "base64"));
  console.log(JSON.stringify({ ...report, isolated: true, image: process.argv[3] }));
}
