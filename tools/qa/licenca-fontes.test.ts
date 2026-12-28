import { expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

type Id = "lamejs" | "fontkit";
type Report = {
  library: Id; revision: string; package: string; version: string; sourceVersion: string;
  expectedSha256: string; size: number; equal: boolean; ok: boolean; differences: string[];
};
type Inspector = {
  inputs(id: Id): string[];
  verifyFile(id: Id, path: string, bytes: Uint8Array): void;
  inspect(id: Id, candidate?: Uint8Array): Report;
  buildArgs(id: Id, work: string, image: string, ci: boolean): string[];
};
const api = import.meta.glob<Inspector>("./licenca-fontes.mjs", { eager: true })["./licenca-fontes.mjs"];
const encoder = readFileSync("node_modules/@breezystack/lamejs/dist/lamejs.js");
const pdf = readFileSync("node_modules/@pdf-lib/fontkit/dist/fontkit.es.js");

test("SM-61 o levantamento registra as versões npm e os módulos realmente usados", () => {
  expect(api?.inspect).toBeTypeOf("function");
  for (const [id, name, bytes, version] of [
    ["lamejs", "@breezystack/lamejs", encoder, "1.2.7"], ["fontkit", "@pdf-lib/fontkit", pdf, "1.1.1"],
  ] as const) {
    const current = api!.inspect(id);
    expect(current).toMatchObject({ library: id, package: name, version, ok: false, equal: false, size: bytes.length,
      expectedSha256: createHash("sha256").update(bytes).digest("hex") });
    expect(current.differences).toContain("sem-resultado");
    console.log("SM61-INSTALADO", name, version, bytes.length, current.expectedSha256);
  }
});

test("a seleção contém somente fontes identificadas e entradas de geração de tabelas", () => {
  expect(api?.inputs).toBeTypeOf("function");
  const lame = api!.inputs("lamejs"), fontkit = api!.inputs("fontkit");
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
  expect(() => api!.inputs("outro" as Id)).toThrow();
});

test("um arquivo trocado, conteúdo musical ou saída da pasta autorizada é recusado", () => {
  expect(api?.verifyFile).toBeTypeOf("function");
  const license = readFileSync("node_modules/@breezystack/lamejs/LICENSE");
  expect(() => api!.verifyFile("lamejs", "LICENSE", license)).not.toThrow();
  for (const path of ["../LICENSE", "/LICENSE", "src/js/Tests.js", "test.wav", "src/js/test.mid"]) {
    expect(() => api!.verifyFile("lamejs", path, license)).toThrow();
  }
  expect(() => api!.verifyFile("lamejs", "LICENSE", Buffer.concat([license, Buffer.of(10)]))).toThrow();
  expect(() => api!.verifyFile("fontkit", "src/index.js", license)).toThrow();
});

test("a comparação detecta um único byte sem executar o módulo candidato", () => {
  expect(api?.inspect).toBeTypeOf("function");
  const copy = Buffer.from(encoder);
  expect(api!.inspect("lamejs", copy)).toMatchObject({
    revision: "1fb0ef5fa177413107e2e107d054a9b994e3f79c", sourceVersion: "1.2.7", equal: true, ok: true,
  });
  copy[0] = copy[0]! ^ 1;
  const changed = api!.inspect("lamejs", copy);
  expect(changed.ok).toBe(false);
  expect(changed.differences).toContain("bytes-divergentes");
  expect(api!.inspect("lamejs", new Uint8Array()).ok).toBe(false);
  expect(api!.inspect("lamejs", Buffer.from("throw new Error('não executar')")).ok).toBe(false);
});

test("mesmos bytes de fontkit não apagam a divergência entre a versão publicada e a de origem", () => {
  expect(api?.inspect).toBeTypeOf("function");
  const result = api!.inspect("fontkit", pdf);
  expect(result).toMatchObject({ revision: "72b8e42bd6a398d496a63a6d483eabeed43861fb", sourceVersion: "1.1.0",
    version: "1.1.1", equal: true, ok: false });
  expect(result.differences).toContain("versao-divergente");
});

test("a compilação exige CI isolado e imagem local fixa, sem rede, token ou diretório do projeto", () => {
  expect(api?.buildArgs).toBeTypeOf("function");
  const id = "sha256:" + "a".repeat(64);
  expect(() => api!.buildArgs("lamejs", "/tmp/ensaio", id, false)).toThrow();
  expect(() => api!.buildArgs("lamejs", "/tmp/ensaio", "node:latest", true)).toThrow();
  const args = api!.buildArgs("lamejs", "/tmp/ensaio", id, true);
  for (const arg of ["--network=none", "--pull=never", "--read-only", "--cap-drop=ALL", "--rm", "--user=1000:1000"]) {
    expect(args).toContain(arg);
  }
  expect(args.join(" ")).not.toMatch(/TOKEN|SECRET|\.env|--privileged|docker\.sock|--env-file/);
  expect(args.join(" ")).not.toContain(process.cwd());
});
