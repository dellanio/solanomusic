// SM-61 · Prova offline, sem instalar pacotes antigos nem executar a saída.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

const compilerSHA = "b79badb219891fa6130bd357dd84888203a7b4ef531c3e0bb4e80f8b586bc0cf";
const packages = [
  {
    name: "@pdf-lib/restructure", version: "0.0.1", bare: false,
    directory: "restructure", inputs: {
      "index.coffee": "ebfbafcb69377c1ab8e6039274a53b6b114f6af9",
      "src/Array.coffee": "5ff7161c9b51c96d264e02402f12834c991d5848",
      "src/Bitfield.coffee": "01f2acee4b4cbbccad93aececb6fd291108461e7",
      "src/Boolean.coffee": "6262c3f26d18eb60f9e94d259e40cf09d35faed5",
      "src/Buffer.coffee": "8c7e0788e29eef81cdadd50c6056f5dd2e4adae2",
      "src/DecodeStream.coffee": "15bf836b37f8b6d8aea599c0e4c9133303b28a7a",
      "src/EncodeStream.coffee": "f0e004808f0cab9dc91b510832bdb123044b64d2",
      "src/Enum.coffee": "408895b1b04d609bf03553c76eacd415db7ecba2",
      "src/LazyArray.coffee": "35d4bc685386bdafa8260c1499dc68a4dd561fec",
      "src/Number.coffee": "61b7b58a29c71fb70586ce91aa5e719659a04adc",
      "src/Optional.coffee": "0ad3c9216a7e45e1215c02f1c1906175af18a9f1",
      "src/Pointer.coffee": "35338ea570cdc640ff73941acb2b711d6b9e6f4d",
      "src/Reserved.coffee": "62429af69f0c36527495ca82a3126df2979037c1",
      "src/String.coffee": "7502f202c756ba86d1f275f63b2f44be7c583bdc",
      "src/Struct.coffee": "da901cbd8c1ed776d045ba1af6015239df3d80e6",
      "src/VersionedStruct.coffee": "f2c8ba18a4c68fc2c8d4e8cecb5c065868144598",
      "src/utils.coffee": "3946663f030c1d599577d18a37fe5efd49023435",
    },
  },
  {
    name: "unicode-trie", version: "0.3.1", bare: true,
    directory: "unicode-trie", inputs: {
      "index.coffee": "7c6f84c0d7210c69cba8dc4063a45bf57a562640",
    },
  },
];

function blob(bytes) {
  return createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex");
}

export function inventory(snapshot) {
  return packages.flatMap(({name, version, bare, directory, inputs}) => {
    const items = snapshot.inventory.packages.filter(p => p.name === name && p.version === version);
    const files = Object.keys(inputs).map(path => path.replace(/\.coffee$/, ".js"));
    if (items.length !== 1 || !isDeepStrictEqual([...items[0].modules].sort(), [...files].sort())) {
      throw new Error("Inventário incorreto para " + name);
    }
    return files.map(file => {
      const path = file.replace(/\.js$/, ".coffee");
      const expected = items[0].blobs[file];
      if (!/^[0-9a-f]{40}$/.test(expected)) throw new Error("Objeto ausente em " + file);
      return {name, version, file, input: directory + "/" + path, source: inputs[path], bare, expected};
    });
  });
}

export function verifyCompiler(bytes) {
  if (createHash("sha256").update(bytes).digest("hex") !== compilerSHA)
    throw new Error("Compilador fora da revisão 1.7.1.");
}

export function checkInputs(rows, read) {
  return rows.map(({input, source, bare}) => {
    const bytes = read(input);
    if (blob(bytes) !== source) throw new Error("Fonte divergente em " + input);
    return {text: bytes.toString("utf8"), bare};
  });
}

export function checkReport(rows, report) {
  const expected = rows.map(row => ({...row, actual: row.expected}));
  if (!isDeepStrictEqual(report, expected)) throw new Error("Reprodução divergente dos módulos CoffeeScript.");
  return rows.length;
}

function reproduce(folder) {
  const snapshot = new URL("../../docs/qa/medicoes/origem-52549126472/fontkit-auditoria.json", import.meta.url);
  const rows = inventory(JSON.parse(readFileSync(snapshot, "utf8")));
  const compiler = readFileSync(join(folder, "compiler/1.7.1.js"));
  verifyCompiler(compiler);
  const inputs = checkInputs(rows, path => readFileSync(join(folder, path)));
  // O filho recebe só os bytes verificados, sem variáveis herdadas nem
  // permissão para abrir arquivos ou iniciar outros processos. O JS produzido volta como texto.
  const input = "(function(){\n" + compiler.toString("utf8") + `
    }).call(module.exports);
    const list = ${JSON.stringify(inputs)};
    process.stdout.write(JSON.stringify(list.map(({text, bare}) =>
      module.exports.CoffeeScript.compile(text, {bare, header: true}))));
  `;
  const result = execFileSync(process.execPath, ["--permission", "--input-type=commonjs", "-"], {
    env: {}, timeout: 15000, input, encoding: "utf8",
  });
  const report = JSON.parse(result).map((text, i) => ({...rows[i], actual: blob(Buffer.from(text))}));
  checkReport(rows, report);
  return report;
}

if (fileURLToPath(import.meta.url) === resolve(process.argv[1] ?? "")) {
  if (process.argv.length !== 3) throw new Error("Informe a pasta dos arquivos de origem.");
  console.log(JSON.stringify(reproduce(resolve(process.argv[2])), null, 2));
}
