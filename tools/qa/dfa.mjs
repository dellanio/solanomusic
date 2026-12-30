// Prova de conteúdo para uma única revisão. Não executar o código comparado.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

const source = "0049905c38d580f471c5eabddfc7599c8b414d6dbc0c643c6ea918f1e1cac8f4";
const method = "transformação textual sem Rollup";
const sha = bytes => createHash("sha256").update(bytes).digest("hex");

export function transform(bytes) {
  if (sha(bytes) !== source) throw new Error("Fonte de dfa fora da revisão verificada.");
  // Conversão das declarações e da exportação para a forma observada.
  // Os ajustes restantes conservam as quebras de linha e a posição dos comentários.
  const body = bytes.toString("utf8")
    .replace(/\b(const|let)\b/g, "var")
    .replace("\n\n/**", "\n/**")
    .replace("export default class ", "\nclass ")
    .replace(/\n\n  \/\*\*/g, "\n  /**")
    .replace(/   \*\/\n/g, "   */\n\n\n")
    .replace("str[p];\n\n", "str[p];\n")
    .replace(/\}\n\n +\/\/ ([^\n]+)\n/g, "} // $1\n\n\n")
    .replace("\n      }\n    };", "\n      }\n\n    };")
    .replace(/\n\}\n$/, "\n\n}\n");
  const output = Buffer.from("'use strict';\n\n" + body +
    "\nmodule.exports = StateMachine;\n//# sourceMappingURL=index.js.map\n");
  const size = output.length;
  const actual = createHash("sha1").update("blob " + size + "\0").update(output).digest("hex");
  return {method, source, size, actual, sha256: sha(output)};
}

export function compare(report) {
  const snapshot = new URL("../../docs/qa/medicoes/origem-52549126472/fontkit-auditoria.json", import.meta.url);
  const entries = JSON.parse(readFileSync(snapshot, "utf8")).inventory.packages;
  const rows = entries.filter(p => p.name === "dfa" && p.version === "1.2.0");
  const sha256 = "1781af74f714561763b2f405b6764d4141876acc167fb0c0aa7160374f97f5ab";
  if (rows.length !== 1 || !isDeepStrictEqual(report, {
    method, source, size: 2462, actual: rows[0].blobs["index.js"], sha256,
  })) throw new Error("Divergência de dfa 1.2.0.");
  return true;
}

if (fileURLToPath(import.meta.url) === resolve(process.argv[1] ?? "")) {
  if (process.argv.length !== 3) throw new Error("Informe o caminho de src/StateMachine.js.");
  const report = transform(readFileSync(process.argv[2]));
  compare(report);
  console.log(JSON.stringify(report, null, 2));
}
