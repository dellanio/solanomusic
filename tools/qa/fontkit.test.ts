import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { inspect } from "./licenca-fontes.mjs";
import { inspectEdition } from "./fontkit.mjs";

const directory = "node_modules/@pdf-lib/fontkit";
const read = (name: string) => readFileSync(join("tools/qa/historico", directory, name));
const installed = JSON.parse(read("package.json").toString("utf8"));
const locked = JSON.parse(readFileSync("tools/qa/historico/package-lock.json", "utf8")).packages[directory];
const bundles = ["es", "es.min", "umd", "umd.min"].map(id => "dist/fontkit." + id + ".js");

const tables = ["indic", "trie", "trieIndic", "trieUse", "use"].map(key => "opentype/shapers/" + key + ".json");

// Cópias locais apenas como controle positivo e negativo da comparação.
// Nenhum teste desta suíte executa o módulo nem simula uma compilação real.
function control() {
  return {
    source: { ...installed, version: "1.1.0" },
    registry: { version: installed.version, "dist.integrity": locked.integrity },
    outputs: Object.fromEntries([
      ...bundles.map(file => [file, read(file)]),
      ...tables.map(file => ["src/" + file, read("es/" + file)]),
    ]),
    inventory: {
      packages: [
        { name: "buffer", version: "5.6.0", license: "MIT", modules: ["index.js"], notices: ["LICENSE"] },
        { name: "dfa", version: "1.0.0", license: "MIT", modules: ["index.js"], notices: [] },
      ],
      external: ["pako"],
      data: [{ name: "codepoints", version: "1.2.0", license: "MIT", modules: [], notices: [] }],
    },
  };
}

test("SM-61 o controle confere quatro distribuições, tipos e manual e conserva a divergência de origem", () => {
  const sample = control();
  const released = readdirSync(join("tools/qa/historico", directory), { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile()).map(entry => {
      const bytes = readFileSync(join(entry.parentPath, entry.name));
      const blob = createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex");
      return [entry.name, bytes.length, blob];
    });
  console.log("SM61-ARQUIVOS", JSON.stringify(released));
  const report = inspectEdition(sample);
  expect(report.equal).toBe(true);
  expect(report.ok).toBe(false);
  expect(report.differences).toContain("versao-divergente");
  expect(report.differences).toContain("sem-gitHead");
  expect(report.differences).toContain("sem-licenca-propria");
  expect(report.fields).toEqual(["version"]);
  expect(report.differences).toContain("documento-divergente:fontkit.d.ts");
  expect(report.probes.types).toMatchObject({ equal: false, singleEdit: true, insertedBytes: 12 });
  expect(report.probes.manifest).toMatchObject({ equal: false, singleEdit: true, insertedBytes: 0 });
  expect(report.bundles.map((entry: { name: string }) => entry.name).sort()).toEqual([...bundles].sort());
  expect(report.bundles.every((entry: { equal: boolean }) => entry.equal)).toBe(true);
  expect(report.documents.map((entry: { name: string }) => entry.name).sort()).toEqual(["README.md","fontkit.d.ts"]);
});

test("um byte alterado em UMD não passa por causa da igualdade do módulo ES", () => {
  const sample = control();
  const name = "dist/fontkit.umd.js";
  sample.outputs[name][0] ^= 1;
  const report = inspectEdition(sample);
  expect(report.equal).toBe(true);
  expect(report.differences).toContain("bytes-divergentes:" + name);
  expect(report.bundles).toContainEqual(expect.objectContaining({ name, equal: false }));
  delete sample.outputs[name];
  expect(() => inspectEdition(sample)).toThrow(/saída|ausente/i);
});

test("as duas cópias de cada tabela exigem conferência independente da entrada ES", () => {
  const sample = control();
  const key = "opentype/shapers/trie.json";
  const initial = inspectEdition(sample);
  expect(initial.tables).toHaveLength(10);
  expect(initial.additionalFiles).toEqual([]);
  sample.outputs["src/" + key][0] ^= 1;
  const changed = inspectEdition(sample);
  expect(changed.equal).toBe(true);
  for (const path of ["es/", "lib/"])
    expect(changed.differences).toContain("tabela-divergente:" + path + key);
});

test("diferenças fora da versão, origem divergente e integridade incorreta não podem desaparecer", () => {
  const sample = control();
  sample.source.types = "outro.d.ts";
  sample.source.license = "outra";
  Object.assign(sample.registry, { gitHead: "1".repeat(40) });
  const report = inspectEdition(sample);
  expect(report.fields).toEqual(["license", "types", "version"]);
  expect(report.differences).toEqual(expect.arrayContaining(["manifesto-divergente", "gitHead-divergente"]));
  sample.registry["dist.integrity"] = "sha512-invalid";
  expect(() => inspectEdition(sample)).toThrow(/integridade/i);
});

test("o inventário separa código incorporado de dados e aponta componentes sem ficha", () => {
  const sample = control();
  sample.inventory.packages.push({ name: "controle-sem-ficha", version: "0.0.1", license: "MIT",
    modules: ["index.js"], notices: [] });
  const report = inspectEdition(sample);
  expect(report.inventory.external).toEqual(["pako"]);
  expect(report.inventory.data).toContainEqual(expect.objectContaining({ name: "codepoints" }));
  // A ficha real de dfa é 1.2.0. O controle usa 1.0.0 e também deve ficar pendente.
  expect(report.unlisted).toEqual(["controle-sem-ficha", "dfa"]);
  expect(report.dataWithoutEntry).toEqual(["codepoints"]);
  expect(report.withoutNotice).toEqual(["controle-sem-ficha","dfa"]);
  expect(report.differences).toContain("componente-sem-ficha");
  sample.inventory.packages = [];
  expect(() => inspectEdition(sample)).toThrow(/inventário/i);
});

const snapshot = JSON.parse(readFileSync("docs/qa/medicoes/origem-52264839131/fontkit-auditoria.json", "utf8"));

test("SM-61 a coleta histórica encontra cada versão e o gerador nos avisos atuais", () => {
  const sample = control();
  sample.inventory = structuredClone(snapshot.inventory);
  const report = inspectEdition(sample);
  expect(report.dataWithoutEntry).toEqual([]);
  expect(report.unlisted).toEqual([]);
  expect(report.withoutNotice).toEqual(snapshot.withoutNotice);
  expect(report.ok).toBe(false);
  expect(report.differences).toContain("sem-gitHead");
  expect(report.differences).toContain("versao-divergente");
});

test("SM-61 o aviso de outra edição ou de outros termos não cobre o componente", () => {
  const sample = control();
  sample.inventory = structuredClone(snapshot.inventory);
  const versions = sample.inventory.packages.filter(p => p.name === "base64-js");
  expect(versions).toHaveLength(2);
  versions[0]!.version = "1.3.10";
  sample.inventory.packages.find(p => p.name === "buffer")!.license = "ISC";
  sample.inventory.data[0]!.version = "1.2.0";
  const report = inspectEdition(sample);
  expect(report.unlisted).toEqual(["base64-js", "buffer"]);
  expect(report.dataWithoutEntry).toEqual(["codepoints"]);
  expect(report.differences).toEqual(expect.arrayContaining(["dados-sem-ficha", "componente-sem-ficha"]));
  sample.inventory.data[0]!.version = "";
  expect(() => inspectEdition(sample)).toThrow(/inventário/i);
});

test("SM-61 os avisos de base64-js e codepoints conservam o texto de cada objeto Git", () => {
  const notes = readFileSync("tools/qa/licenses/fontkit.txt", "utf8");
  const rows = [
    ["codepoints", "1.3.0", "foliojs/codepoints", "9004b7fa6d806891aec4e0c1a06ce3c912e86fd2", "34d142021809672bcbbd880ec9c8957d9c474dd2", 1077],
    ["base64-js", "1.3.0", "beatgammit/base64-js", "e331da161ff0af7f7745b738b2217ebb35c62c49", "96d3f68a09620657bcbdbfd3fe47cc0b4b834924", 1066],
    ["base64-js", "1.3.1", "beatgammit/base64-js", "3c7872b37c994e1d8ee91314b5975b0730692ff6", "6d52b8acfbe771e96a1b862c620f00efd7d48d1e", 1081],
  ] as const;
  for (const [name, version, owner, ref, expected, size] of rows) {
    const start = name + " · " + version + " · MIT · " + owner + "\nhttps://github.com/" + owner + "/blob/" + ref + "/LICENSE\n";
    const parts = notes.split("\n" + start);
    expect(parts.length, name + "@" + version).toBe(2);
    const bytes = Buffer.from(parts[1]!).subarray(0, size);
    const blob = createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex");
    expect(blob).toBe(expected);
  }
});

test("SM-61 nenhum item pode sumir ou se repetir no inventário reproduzido", () => {
  const sample = control();
  sample.inventory = structuredClone(snapshot.inventory);
  expect(inspectEdition(sample).differences).not.toContain("inventario-divergente");
  const rows = sample.inventory.packages;
  const duplicate = structuredClone(rows[0]!);
  const removed = rows.pop()!;
  expect(inspectEdition(sample).differences).toContain("inventario-divergente");
  rows.push(duplicate);
  expect(inspectEdition(sample).differences).toContain("inventario-divergente");
  rows[rows.length - 1] = removed;
  sample.inventory.data[0]!.modules.pop();
  expect(inspectEdition(sample).differences).toContain("inventario-divergente");
});

test("SM-61 uma troca do objeto de um módulo precisa de uma nova revisão", () => {
  const sample = control();
  const copy = structuredClone(snapshot.inventory);
  const item = copy.packages[0];
  item.blobs[item.modules[0]] = "0".repeat(40);
  sample.inventory = copy;
  const report = inspectEdition(sample);
  expect(report.unlisted).toEqual([]);
  expect(report.differences).toContain("inventario-divergente");
});

test("SM-61 os sete pacotes sem aviso na raiz têm uma referência de origem por versão", () => {
  const folder = "docs/qa/medicoes/origem-52264839131/";
  const sources: {entries: Array<{
    name: string; version: string; repository: string; revision: string;
    matched: string[]; unconfirmed: string[]; notice: unknown;
  }>} = JSON.parse(readFileSync(folder + "objetos.json", "utf8"));
  const notes = readFileSync("tools/qa/licenses/fontkit.txt", "utf8");
  const pending = sources.entries.filter(entry => entry.notice === null);
  const inventory = snapshot.inventory.packages as Array<{
    name: string; version: string; modules: string[]; notices: string[];
  }>;
  expect(pending.map(item => item.name).sort()).toEqual(snapshot.withoutNotice);
  for (const entry of pending) {
    const id = entry.name + "@" + entry.version;
    const item = inventory.find(row => row.name === entry.name && row.version === entry.version);
    expect(item?.notices, id).toEqual([]);
    expect([...entry.matched, ...entry.unconfirmed].sort(), id).toEqual([...item!.modules].sort());
    const url = "https://github.com/" + entry.repository + "/blob/" + entry.revision;
    expect(notes.split("\n"), id).toContain(id + " · " + url + "/package.json");
    if (entry.unconfirmed.length) expect(notes.split("\n"), id).toContain(url + "/README.md");
  }
});

test("SM-61 a ficha liga os sete cabeçalhos às declarações preservadas", () => {
  const notes = readFileSync("tools/qa/licenses/fontkit.txt", "utf8");
  const digest = (value: string) => createHash("sha256").update(value).digest("hex");
  const apache = notes.match(/\/\* Copyright 2013 Google Inc\.[\s\S]*?limitations under the License\./)?.[0];
  const joyent = notes.match(/Copyright Joyent, Inc\.[\s\S]*?USE OR OTHER DEALINGS IN THE SOFTWARE\./)?.[0];
  expect(digest(apache ?? "")).toBe("cdaf58960a28099d1ebbd34282a92a63090efabe83dbdde51e1fdd7ed4c29af6");
  expect(digest(joyent ?? "")).toBe("2b4aef6b8e85a528aaf8294a4e975b9a7e278bc893b97652c5f946cd6ab751bd");
  const base = "https://github.com/Hopding/brotli.js/blob/9e1b097706fefb429808d7ffaa6629d6bed6ea1c/";
  for (const file of ["bit_reader", "context", "decode", "dictionary", "prefix", "transform"]) {
    expect(notes.includes(base + "dec/" + file + ".js#L1-L13"), file).toBe(true);
  }
  const util = "https://github.com/calvinmetcalf/rollup-plugin-node-builtins/blob/385b27079d74dff17eaaff87215078b407f44946/src/es6/util.js";
  expect(notes.includes(util + "#L1-L20")).toBe(true);
});

test("mesmos bytes de fontkit não apagam a divergência entre a versão publicada e a de origem", () => {
  const pdf = read("dist/fontkit.es.js");
  const result = inspect("fontkit", pdf);
  expect(inspect("fontkit")).toMatchObject({size:pdf.length,expectedSha256:createHash("sha256").update(pdf).digest("hex")});
  expect(result).toMatchObject({ revision: "72b8e42bd6a398d496a63a6d483eabeed43861fb", sourceVersion: "1.1.0",
    version: "1.1.1", equal: true, ok: false });
  expect(result.differences).toContain("versao-divergente");
});
