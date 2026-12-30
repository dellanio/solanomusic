import { expect, test } from "vitest";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import * as api from "./licenca-fontes.mjs";

const encoder = readFileSync("node_modules/@breezystack/lamejs/dist/lamejs.js");
const pdf = readFileSync("node_modules/@pdf-lib/fontkit/dist/fontkit.es.js");

test("SM-61 o levantamento registra as versões npm e os módulos realmente usados", () => {
  for (const [id, name, bytes, version] of [
    ["lamejs", "@breezystack/lamejs", encoder, "1.2.7"], ["fontkit", "@pdf-lib/fontkit", pdf, "1.1.1"],
  ] as const) {
    const current = api.inspect(id);
    expect(current).toMatchObject({ library: id, package: name, version, ok: false, equal: false, size: bytes.length,
      expectedSha256: createHash("sha256").update(bytes).digest("hex") });
    expect(current.differences).toContain("sem-resultado");
    console.log("SM61-INSTALADO", name, version, bytes.length, current.expectedSha256);
  }
});

test("a seleção contém somente fontes identificadas e entradas de geração de tabelas", () => {
  const lame = api.inputs("lamejs"), fontkit = api.inputs("fontkit");
  expect(lame).toHaveLength(40);
  expect(fontkit).toHaveLength(118);
  expect(lame).toContain("src/js/index.js");
  expect(lame).toContain("pnpm-lock.yaml");
  expect(fontkit).toContain("src/opentype/shapers/indic.machine");
  expect(fontkit).toContain("src/opentype/shapers/use.machine");
  expect(fontkit).toContain("yarn.lock");
  for (const path of [...lame, ...fontkit]) {
    expect(path).not.toMatch(/test|fixture|demo|example|\.\.|\.wav|\.mp3|\.mid|\.ttf|\.otf/i);
  }
  expect(() => api.inputs("outro")).toThrow();
});

test("um arquivo trocado, conteúdo musical ou saída da pasta autorizada é recusado", () => {
  const license = readFileSync("node_modules/@breezystack/lamejs/LICENSE");
  expect(() => api.verifyFile("lamejs", "LICENSE", license)).not.toThrow();
  for (const path of ["../LICENSE", "/LICENSE", "src/js/Tests.js", "test.wav", "src/js/test.mid"]) {
    expect(() => api.verifyFile("lamejs", path, license)).toThrow();
  }
  expect(() => api.verifyFile("lamejs", "LICENSE", Buffer.concat([license, Buffer.of(10)]))).toThrow();
  expect(() => api.verifyFile("fontkit", "src/index.js", license)).toThrow();
});

test("a comparação detecta um único byte sem executar o módulo candidato", () => {
  const copy = Buffer.from(encoder);
  expect(api.inspect("lamejs", copy)).toMatchObject({
    revision: "1fb0ef5fa177413107e2e107d054a9b994e3f79c", sourceVersion: "1.2.7", equal: true, ok: true,
  });
  copy[0] = copy[0]! ^ 1;
  const changed = api.inspect("lamejs", copy);
  expect(changed.ok).toBe(false);
  expect(changed.differences).toContain("bytes-divergentes");
  expect(api.inspect("lamejs", new Uint8Array()).ok).toBe(false);
  expect(api.inspect("lamejs", Buffer.from("throw new Error('não executar')")).ok).toBe(false);
});

test("SM-61 · reservar só o JS conferido para a troca e nunca sobrescrever uma saída", () => {
  const dir = mkdtempSync(join(tmpdir(), "sm61-modulo-"));
  const path = join(dir, "recomposto.js");
  try {
    expect(() => api.saveEncoder(encoder.subarray(1), path)).toThrow(/divergente/);
    expect(existsSync(path)).toBe(false);
    api.saveEncoder(encoder, path);
    expect(readFileSync(path).equals(encoder)).toBe(true);
    expect(() => api.saveEncoder(encoder, path)).toThrow();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("mesmos bytes de fontkit não apagam a divergência entre a versão publicada e a de origem", () => {
  const result = api.inspect("fontkit", pdf);
  expect(result).toMatchObject({ revision: "72b8e42bd6a398d496a63a6d483eabeed43861fb", sourceVersion: "1.1.0",
    version: "1.1.1", equal: true, ok: false });
  expect(result.differences).toContain("versao-divergente");
});

test("a compilação exige CI isolado e imagem local fixa, sem rede, token ou diretório do projeto", () => {
  const id = "sha256:" + "a".repeat(64);
  expect(() => api.buildArgs("lamejs", "/tmp/ensaio", id, false)).toThrow();
  expect(() => api.buildArgs("lamejs", "/tmp/ensaio", "node:latest", true)).toThrow();
  const args = api.buildArgs("lamejs", "/tmp/ensaio", id, true);
  for (const arg of ["--network=none", "--pull=never", "--read-only", "--cap-drop=ALL", "--rm", "--user=1000:1000"]) {
    expect(args).toContain(arg);
  }
  expect(args.join(" ")).not.toMatch(/TOKEN|SECRET|\.env|--privileged|docker\.sock|--env-file/);
  expect(args.join(" ")).not.toContain(process.cwd());
});

test("SM-61 os arquivos pré-gerados de Unicode não podem entrar como fontes", () => {
  expect(api.inputs("unicode").sort()).toEqual([
    "babel.config.js", "package.json", "src/generate.js", "src/index.js", "yarn.lock",
  ]);
  for (const file of ["src/data.json", "src/trie.json", "es/index.js", "test/test.js", "../package.json"])
    expect(() => api.verifyFile("unicode", file, Buffer.of(1))).toThrow(/seleção/);
  expect(() => api.verifyFile("unicode", "src/index.js", Buffer.of(1))).toThrow(/diferente/);
  expect(api.buildArgs("unicode", "/tmp/solano", "sha256:" + "1".repeat(64), true))
    .toEqual(expect.arrayContaining(["--network=none", "--read-only", "--user=1000:1000"]));
});

test("SM-61 Unicode exige três objetos e confere o conteúdo de cada um", () => {
  const report = api.inspect("unicode");
  expect(report.ok).toBe(false);
  expect(report.files.map(row => row.file)).toEqual(["es/data.json", "es/index.js", "es/trie.json"]);
  const files = report.files.map((row: {file: string}) => [row.file, Buffer.from("x").toString("base64")]);
  const pack = (values: string[][]) => Buffer.from(JSON.stringify(Object.fromEntries(values)));
  for (const list of [files.slice(1), [...files, ["es/extra.js", "eA=="]], [[files[0][0], "!"], ...files.slice(1)]])
    expect(() => api.inspect("unicode", pack(list))).toThrow(/Unicode/);
  const changed = api.inspect("unicode", pack(files));
  expect(changed.ok).toBe(false);
  expect(changed.differences).toHaveLength(3);
  expect(changed.files.every(row => !row.equal)).toBe(true);
});

test("SM-61 cada um dos 99 módulos tem correspondência direta ou prova de geração", () => {
  const root = "docs/qa/medicoes/";
  const read = (file: string) => JSON.parse(readFileSync(root + file, "utf8"));
  const inventory = read("origem-52549126472/fontkit-auditoria.json").inventory.packages;
  const entries: Array<{name: string; version: string; matched: string[]; unconfirmed: string[]}> =
    read("origem-52264839131/objetos.json").entries;
  const coffee = read("coffee-1.7.1.json");
  const dfa = read("dfa-1.2.0.json");
  const unicode = read("unicode-52601701546.json");
  expect(unicode).toMatchObject({ isolated:true, ok:true, differences:[], revision:api.inspect("unicode").revision });
  expect(unicode.files).toHaveLength(3);
  const generated: Array<{name: string; version: string; file: string; actual: string}> = [
    ...coffee,
    {name:"dfa", version:"1.2.0", file:"index.js", actual:dfa.actual},
    ...unicode.files.map((row: {file: string; actual: string}) => ({...row, name:unicode.package, version:unicode.version})),
  ];
  const seen = new Set<string>();
  let direct = 0;
  for (const pkg of inventory) {
    const source = entries.find(row => row.name === pkg.name && row.version === pkg.version)!;
    expect([...source.matched, ...source.unconfirmed].sort()).toEqual([...pkg.modules].sort());
    direct += source.matched.length;
    for (const file of source.unconfirmed) {
      const key = pkg.name + "@" + pkg.version + "/" + file;
      const candidates = generated.filter(row =>
        row.name === pkg.name && row.version === pkg.version && row.file === file);
      expect(candidates, key).toHaveLength(1);
      expect(candidates[0]!.actual, key).toBe(pkg.blobs[file]);
      seen.add(key);
    }
  }
  expect([direct, seen.size, generated.length]).toEqual([77, 22, 22]);
});
