import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { inspectEdition } from "./fontkit.mjs";

const directory = "node_modules/@pdf-lib/fontkit";
const read = (name: string) => readFileSync(join(directory, name));
const installed = JSON.parse(read("package.json").toString("utf8"));
const locked = JSON.parse(readFileSync("package-lock.json", "utf8")).packages[directory];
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
  const released = readdirSync(directory, { recursive: true, withFileTypes: true })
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
  expect(report.unlisted).toEqual(["controle-sem-ficha"]);
  expect(report.withoutNotice).toEqual(["controle-sem-ficha","dfa"]);
  expect(report.differences).toContain("componente-sem-ficha");
  sample.inventory.packages = [];
  expect(() => inspectEdition(sample)).toThrow(/inventário/i);
});
