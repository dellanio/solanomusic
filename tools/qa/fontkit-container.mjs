// Prova complementar recebida em stdin. Somente o contêiner descartável
// contém o compilador e as dependências instaladas a partir de yarn.lock.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync, readFileSync, readdirSync, realpathSync, symlinkSync, writeFileSync,
} from "node:fs";
import { networkInterfaces } from "node:os";
import { join } from "node:path";

const work = "/tmp/biblioteca";
const modules = "/opt/origem/node_modules/";
const json = path => JSON.parse(readFileSync(path, "utf8"));
const sorted = items => [...new Set(items)].sort();
const blob = bytes => createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex");

function run(script, args, extra) {
  execFileSync(process.execPath, [modules + script, ...args], {
    cwd: work, timeout: 80_000, killSignal: "SIGKILL", stdio: "ignore",
    env: {
      PATH: modules + ".bin:/usr/local/bin:/usr/bin:/bin", HOME: "/tmp", TMPDIR: "/tmp",
      TZ: "UTC", LANG: "C.UTF-8", BABEL_DISABLE_CACHE: "1", ...extra,
    },
  });
}

function identify(root, paths) {
  const { name, version, license } = json(join(root, "package.json"));
  const notices = readdirSync(root).filter(path => /^(?:licen[cs]e|copying|notice)(?:\..*)?$/i.test(path)).sort();
  const files = sorted(paths);
  return {
    name, version, license: typeof license === "string" ? license : null, notices, modules: files,
    blobs: Object.fromEntries(files.map(file => [file, blob(readFileSync(join(root, file)))])),
  };
}

function inventory() {
  const graph = json(work + "/retidos.json");
  const packages = new Map();
  let virtual = 0, source = 0;
  for (const id of graph.ids) {
    if (id.startsWith("\0")) {
      virtual++;
      continue;
    }
    const path = realpathSync(id);
    if (path.startsWith(work + "/src/")) {
      source++;
      continue;
    }
    if (!path.startsWith(modules)) throw new Error();
    const relative = path.split("/node_modules/").at(-1).split("/");
    const file = relative.slice(relative[0].startsWith("@") ? 2 : 1).join("/");
    if (!file) throw new Error();
    const root = path.slice(0, -1 - file.length);
    if (!packages.has(root)) packages.set(root, []);
    packages.get(root).push(file);
  }
  const files = sorted(readFileSync(work + "/ucd.txt", "utf8").trim().split("\n"));
  if (!files.length || files.some(file => !/^data\/(?:extracted\/)?[A-Za-z]+\.txt$/.test(file))) throw new Error();
  const data = identify(modules + "codepoints", files);
  // Identifica a edição da base de caracteres a partir do cabeçalho distribuído.
  const header = readFileSync(modules + "codepoints/data/Blocks.txt", "utf8").split("\n")[0];
  data.unicode = /^# Blocks-([0-9.]+)\.txt/.exec(header)?.[1] ?? null;
  return {
    external: graph.imports.sort(), virtual, source, data: [data],
    packages: [...packages].map(([root, files]) => identify(root, files))
      .sort((a, b) => (a.name + a.version).localeCompare(b.name + b.version, "en")),
  };
}

let stage = "isolamento";
try {
  if (process.argv[2] !== "fontkit" || process.getuid() !== 1000 ||
      Object.values(networkInterfaces()).flat().some(net => !net.internal) ||
      Object.keys(process.env).some(key => /TOKEN|CREDENTIAL|PASSWORD|SECRET|_KEY$/.test(key))) throw new Error();
  stage = "entradas";
  for (const file of ["package.json", "yarn.lock"]) {
    if (!readFileSync("/opt/origem/" + file).equals(readFileSync("/fontes/" + file))) throw new Error();
  }
  cpSync("/fontes", work, { recursive: true });
  symlinkSync("/opt/origem/node_modules", work + "/node_modules", "dir");

  // Anotar apenas os nomes das tabelas de codepoints lidas pelos geradores.
  // O observador devolve sem mudanças o resultado da chamada original.
  writeFileSync(work + "/dados.cjs", [
    'const fs = require("fs"), read = fs.readFileSync;',
    'fs.readFileSync = function (path, ...args) {',
    '  const result = read.call(this, path, ...args);',
    '  if (typeof path === "string" && path.includes("/node_modules/codepoints/data/") && path.endsWith(".txt"))',
    '    fs.appendFileSync("/tmp/biblioteca/ucd.txt", path.split("/node_modules/codepoints/").pop() + "\\n");',
    '  return result;',
    '};',
  ].join("\n"));
  for (const script of ["generate-data", "gen-use", "gen-indic"]) {
    stage = script;
    run("@babel/node/bin/babel-node.js", ["src/opentype/shapers/" + script + ".js"],
      { MODULE_TYPE: "commonjs", NODE_OPTIONS: "--require=" + work + "/dados.cjs" });
  }

  // Um observador de saída do Rollup registra somente os módulos retidos
  // na entrada ES usada pelo editor. Nenhuma saída JavaScript é executada.
  writeFileSync(work + "/observado.config.js", [
    'import original from "./rollup.config.js";',
    'import { writeFileSync } from "fs";',
    'const observer = { name: "solano-qa", generateBundle(options, result) {',
    '  const chunks = Object.values(result).filter(entry => entry.type === "chunk");',
    '  if (chunks.length !== 1) throw new Error();',
    '  const { modules, imports } = chunks[0];',
    '  const ids = Object.keys(modules).filter(id => modules[id].renderedLength > 0);',
    '  writeFileSync("retidos.json", JSON.stringify({ ids, imports }));',
    '} };',
    'export default { ...original, plugins: [...original.plugins, observer] };',
  ].join("\n"));

  const outputs = {};
  for (const format of ["es", "umd"]) {
    for (const min of [false, true]) {
      stage = format + (min ? "-min" : "");
      const file = "dist/fontkit." + format + (min ? ".min" : "") + ".js";
      const config = stage === "es" ? "observado.config.js" : "rollup.config.js";
      run("rollup/dist/bin/rollup", ["-c", config, "-o", file],
        { MODULE_TYPE: format === "es" ? "esm" : format, UGLIFY: String(min) });
      outputs[file] = readFileSync(join(work, file)).toString("base64");
    }
  }
  stage = "tabelas";
  for (const index of ["indic", "trie", "trieIndic", "trieUse", "use"]) {
    const file = "src/opentype/shapers/" + index + ".json";
    outputs[file] = readFileSync(join(work, file)).toString("base64");
  }
  stage = "inventario";
  process.stdout.write(JSON.stringify({ outputs, inventory: inventory() }));
} catch {
  console.error("SM61-ETAPA " + stage);
  process.exitCode = 1;
}
