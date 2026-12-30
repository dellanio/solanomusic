// Leitura de dados sem carregar o código do pacote.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

const table = JSON.parse(readFileSync(new URL("ucd.json", import.meta.url), "utf8"));

export function verify(version, files) {
  const entry = table.releases[version];
  if (!Object.hasOwn(table.releases, version) || Object.keys(files).length !== 13 ||
      !isDeepStrictEqual(entry.files, files)) throw new Error("Dados Unicode fora da revisão " + version);
  return {version, unicode: entry.unicode, checked: 13, revision: entry.revision};
}

if (fileURLToPath(import.meta.url) === resolve(process.argv[1] ?? "")) {
  const root = "/opt/origem/node_modules/codepoints";
  const {name, version} = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  if (name !== "codepoints" || version !== "1.2.1") throw new Error("Edição inesperada de codepoints.");
  const files = {};
  for (const path of readdirSync(join(root, "data"), {recursive:true})) {
    if (!path.endsWith(".txt")) continue;
    const bytes = readFileSync(join(root, "data", path));
    files["data/" + path] = createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex");
  }
  console.log(JSON.stringify(verify(version, files)));
}
