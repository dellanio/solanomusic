// O pacote antigo deve continuar REPROVADO e fora do editor. Somente a
// reprodução exata da perícia histórica é um resultado esperado aqui.
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const json = path => JSON.parse(readFileSync(path, "utf8"));
const reference = json("docs/qa/medicoes/origem-52549126472/fontkit-auditoria.json");
export function verifyHistory(report, rootLock) {
  assert.equal(Object.keys(rootLock.packages).some(k => k.endsWith("node_modules/@pdf-lib/fontkit")), false);
  assert.equal(report.ok, false);
  assert.equal(report.isolated, true);
  assert.equal(report.equal, true);
  // A identidade da imagem varia por compilação. Todos os outros dados,
  // inclusive os quatro pacotes de JS, os documentos e tabelas, são fixos.
  const {image, ...expected} = reference;
  const {image: current, ...actual} = report;
  assert.match(current, /^sha256:[a-f0-9]{64}$/);
  assert.deepEqual(actual, expected);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  verifyHistory(json("build/qa/origem/fontkit-auditoria.json"), json("package-lock.json"));
  console.log("Divergência histórica reproduzida. Edição 1.1.1 continua reprovada e ausente do editor.");
}
