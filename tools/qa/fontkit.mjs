// Auditoria complementar da publicação 1.1.1. A prova original das entradas
// ES e a regra de divergência de versão continuam em licenca-fontes.mjs.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync,
  realpathSync, rmSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { buildArgs, inputs, inspect, verifyFile } from "./licenca-fontes.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const project = resolve(here, "../..");
const dependency = "node_modules/@pdf-lib/fontkit";
const directory = join(here, "historico", dependency);
const json = path => JSON.parse(readFileSync(path, "utf8"));
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const blob = bytes => createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex");
const names = ["es", "es.min", "umd", "umd.min"].map(id => "dist/fontkit." + id + ".js");
const indexes = ["indic", "trie", "trieIndic", "trieUse", "use"].map(key => "opentype/shapers/" + key + ".json");
const revision = "72b8e42bd6a398d496a63a6d483eabeed43861fb";
// IDs dos objetos Git para esses dois arquivos no mesmo commit de Hopding/fontkit.
const documents = {
  "README.md": "bc613ebe002ef66c0353d2be0019f64d0c2f0657",
  "fontkit.d.ts": "06bdcb1de513d07a3ba5710f28a3ae10b3a9c389",
};

// Uma hipótese de diferença só é registrada se reverter uma ocorrência
// única em memória produzir o objeto Git exato. O arquivo e o resultado
// da comparação original permanecem intactos mesmo se a hipótese fechar.
function probe(file, expected, publishedText, sourceText) {
  const bytes = readFileSync(join(directory, file));
  const actual = blob(bytes);
  const start = bytes.indexOf(publishedText);
  const unique = start >= 0 && bytes.indexOf(publishedText, start + 1) < 0;
  const width = Buffer.byteLength(publishedText);
  const restored = unique ? blob(Buffer.concat([
    bytes.subarray(0, start), Buffer.from(sourceText), bytes.subarray(start + width),
  ])) : null;
  return {
    file, expected, actual, equal: expected === actual, singleEdit: restored === expected,
    offset: unique ? start : null, insertedBytes: width - Buffer.byteLength(sourceText),
  };
}

function coverage(inventory) {
  const incomplete = row => !row || [row.name, row.version, row.license].some(
    field => typeof field !== "string" || !field.trim() || /[·\r\n]/.test(field)
  ) || !Array.isArray(row.notices);
  if (!Array.isArray(inventory?.packages) || !inventory.packages.length ||
      !Array.isArray(inventory.data) || inventory.data.some(incomplete) ||
      !inventory.data.some(row => row.name === "codepoints") ||
      !Array.isArray(inventory.external) ||
      inventory.packages.some(row => incomplete(row) || !row.modules?.length))
    throw new Error("Inventário de componentes incompleto.");
  const text = readFileSync(join(here, "licenses/fontkit.txt"), "utf8");
  // Um mesmo nome pode ter várias versões com avisos diferentes.
  // A ficha registra a declaração do pacote. A suficiência dos termos ainda exige revisão.
  const mentions = new Set(text.split(/\r?\n/).flatMap(line => {
    const fields = line.split(" · ");
    return fields.length >= 4 && fields[3].trim() ? [fields.slice(0, 3).join(" · ")] : [];
  }));
  const absent = row => !mentions.has([row.name, row.version, row.license].join(" · "));
  const missing = list => [...new Set(list.map(row => row.name))].sort();
  return {
    inventory,
    unlisted: missing(inventory.packages.filter(absent)),
    withoutNotice: missing(inventory.packages.filter(item => !item.notices.length)),
    dataWithoutEntry: missing(inventory.data.filter(absent)),
  };
}

export function inspectEdition({ source, registry, outputs, inventory }) {
  const lock = json(join(here, "historico/package-lock.json")).packages[dependency];
  if (!lock.integrity || lock.integrity !== registry["dist.integrity"] || registry.version !== lock.version)
    throw new Error("Versão ou integridade do registro npm divergente.");
  const installed = json(join(directory, "package.json"));
  const bundles = names.map(name => {
    const bytes = readFileSync(join(directory, name));
    const rebuilt = outputs[name];
    if (!Buffer.isBuffer(rebuilt) || !rebuilt.length) throw new Error("Saída ausente em " + name);
    return {
      name, equal: bytes.equals(rebuilt), installed: bytes.length, rebuilt: rebuilt.length,
      sha256: sha(bytes), rebuiltSha256: sha(rebuilt),
    };
  });
  const tables = indexes.flatMap(file => {
    const rebuilt = outputs["src/" + file];
    if (!Buffer.isBuffer(rebuilt) || !rebuilt.length) throw new Error("Tabela ausente em " + file);
    return ["es/", "lib/"].map(prefix => {
      const name = prefix + file;
      const bytes = readFileSync(join(directory, name));
      return { name, equal: bytes.equals(rebuilt), installed: bytes.length, rebuilt: rebuilt.length,
        sha256: sha(bytes), rebuiltSha256: sha(rebuilt) };
    });
  });
  const esm = inspect("fontkit", outputs["dist/fontkit.es.js"]);
  if (esm.revision !== revision || source.version !== esm.sourceVersion)
    throw new Error("A edição de origem mudou. Reveja a seleção de documentos.");
  const probes = {
    manifest: probe("package.json", "a93e43c6cf2d6914f47584f90bf0b061e7d72c17",
      '"version": "1.1.1"', '"version": "1.1.0"'),
    types: probe("fontkit.d.ts", documents["fontkit.d.ts"],
      "[key: string]: boolean | undefined;", "[key: string]: boolean;"),
  };
  const fields = [...new Set([...Object.keys(source), ...Object.keys(installed)])].sort()
    .filter(key => !isDeepStrictEqual(source[key], installed[key]));
  const found = Object.entries(documents).map(([name, expected]) => {
    const bytes = readFileSync(join(directory, name));
    const gitBlob = blob(bytes);
    return { name, expected, gitBlob, equal: gitBlob === expected, sha256: sha(bytes) };
  });
  const license = readdirSync(directory).filter(name => /^(?:licen[cs]e|copying|notice)(?:\..*)?$/i.test(name));
  const files = readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => join(entry.parentPath, entry.name).slice(directory.length + 1)).sort();
  const expectedFiles = new Set([...names, ...tables.map(row => row.name), ...Object.keys(documents), "package.json", ...license]);
  const additionalFiles = files.filter(file => !expectedFiles.has(file));
  const analysis = coverage(inventory);
  const differences = [...esm.differences];
  // O coletor ordena os módulos e pacotes. A comparação nos dois sentidos
  // também detecta omissões, duplicações e trocas dos objetos do código.
  const reference = json(join(project, "docs/qa/medicoes/origem-52264839131/fontkit-auditoria.json"));
  if (reference.revision !== revision || !isDeepStrictEqual(inventory, reference.inventory))
    differences.push("inventario-divergente");
  for (const entry of bundles)
    if (!entry.equal) differences.push("bytes-divergentes:" + entry.name);
  for (const entry of tables)
    if (!entry.equal) differences.push("tabela-divergente:" + entry.name);
  for (const entry of found)
    if (!entry.equal) differences.push("documento-divergente:" + entry.name);
  if (fields.some(field => field !== "version")) differences.push("manifesto-divergente");
  if (!registry.gitHead) differences.push("sem-gitHead");
  else if (registry.gitHead !== revision) differences.push("gitHead-divergente");
  if (!license.length) differences.push("sem-licenca-propria");
  if (additionalFiles.length) differences.push("arquivos-sem-comparacao");
  if (analysis.unlisted.length) differences.push("componente-sem-ficha");
  if (analysis.dataWithoutEntry.length) differences.push("dados-sem-ficha");
  if (!isDeepStrictEqual(inventory.external, ["pako"])) differences.push("externos-divergentes");
  return {
    ...esm, bundles, tables, fields, probes, documents: found, license, additionalFiles,
    registry: {
      version: registry.version, integrity: registry["dist.integrity"], gitHead: registry.gitHead ?? null,
      published: registry.time?.[registry.version] ?? null,
    },
    ...analysis, differences, ok: !differences.length,
  };
}

export function rebuild(source, image) {
  const ci = process.env.CI === "true" && process.env.GITHUB_ACTIONS === "true";
  if (!ci) throw new Error("Prova de compilação reservada ao CI.");
  const temp = mkdtempSync(join(tmpdir(), "solano-fontkit-"));
  try {
    const tree = join(temp, "fontes");
    const root = realpathSync(source);
    const args = buildArgs("fontkit", tree, image, ci);
    for (const file of inputs("fontkit")) {
      const path = join(root, file);
      if (realpathSync(path) !== path || !lstatSync(path).isFile() || lstatSync(path).size > 512 * 1024)
        throw new Error("Entrada de comparação irregular.");
      const bytes = readFileSync(path);
      verifyFile("fontkit", file, bytes);
      mkdirSync(dirname(join(tree, file)), { recursive: true });
      writeFileSync(join(tree, file), bytes, { flag: "wx", mode: 0o644 });
    }
    chmodSync(tree, 0o755);
    let result;
    try {
      result = execFileSync("docker", args, {
        cwd: temp, env: { PATH: "/usr/local/bin:/usr/bin:/bin", HOME: temp },
        input: Buffer.concat(["fontkit-labels.mjs", "fontkit-container.mjs"]
          .map(file => readFileSync(join(here, file)))),
        stdio: ["pipe", "pipe", "pipe"], timeout: 420_000, maxBuffer: 12 * 1024 * 1024,
      });
    } catch (error) {
      const stage = String(error.stderr ?? "").match(/SM61-ETAPA ([a-z-]{2,30})/)?.[1] ?? "docker";
      throw new Error("A recompilação não terminou na etapa " + stage + ".");
    }
    return { ...JSON.parse(result.toString("utf8")), manifest: json(join(tree, "package.json")) };
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

function compile(source, image) {
  const { inventory, outputs, manifest } = rebuild(source, image);
  const report = inspectEdition({
    source: manifest,
    registry: json(join(project, "build/qa/origem/publicacao.json")),
    outputs: Object.fromEntries([...names, ...indexes.map(file => "src/" + file)]
      .map(name => [name, Buffer.from(outputs[name], "base64")])),
    inventory,
  });
  return { ...report, isolated: true, image };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 4) throw new Error("Informe diretório de origem e ID da imagem.");
    const report = compile(process.argv[2], process.argv[3]);
    console.log(JSON.stringify(report));
    if (!report.ok) process.exitCode = 2;
  } catch (error) {
    const message = error.code ? "Entrada indisponível (" + error.code + ")." : error.message;
    console.log(JSON.stringify({ library: "fontkit", ok: false, error: message }));
    process.exitCode = 1;
  }
}
