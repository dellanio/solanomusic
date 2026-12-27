import { Buffer } from "node:buffer";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { expect, test } from "vitest";
import ensemble from "../fixtures/ensemble.json";
import { readProject, writeProject } from "../../src/core/archive";

test("SM-06: preserva vozes, letras, cifras, vistas e quebras no ZIP", async () => {
  const bytes = await writeProject(ensemble);
  const files = unzipSync(bytes);
  expect(Object.keys(files).sort()).toEqual([
    "instruments.json", "layouts.json", "manifest.json", "score.json",
  ]);
  const loaded = await readProject(bytes);
  expect(loaded).toEqual({ status: "ok", project: ensemble });
});

test("uma versão futura devolve o original sem tentar interpretar o conteúdo", async () => {
  const data = zipSync({ "manifest.json": strToU8('{"schemaVersion":42}') }, { level: 0 });
  const copy = data.slice();
  const result = await readProject(data);
  expect(result.status).toBe("unsupported");
  if (result.status !== "unsupported") throw new Error("Abertura indevida.");
  data.fill(0);
  expect(result.bytes).toEqual(copy);
  expect(result.message).toContain("42");
});

test("recusa projeto adulterado, truncado ou com arquivo extra", async () => {
  const bytes = await writeProject(ensemble);
  const files = unzipSync(bytes);
  const edited = strFromU8(files["score.json"]!).replace("Ensaio", "ENSAIO");
  files["score.json"] = strToU8(edited);
  await expect(readProject(zipSync(files, { level: 0 }))).rejects.toThrow(/integridade/i);
  await expect(readProject(bytes.slice(0, 20))).rejects.toThrow();
  const extra = { ...unzipSync(bytes), "segredo.txt": strToU8("x") };
  await expect(readProject(zipSync(extra, { level: 0 }))).rejects.toThrow();
});

test("recusa referências órfãs e propriedades privadas antes de gravar", async () => {
  await expect(writeProject({ ...ensemble, instruments: [] })).rejects.toThrow();
  await expect(writeProject({ ...ensemble, ownerUid: "privado" })).rejects.toThrow();
  await expect(writeProject({ ...ensemble, layouts: { view: "written", breaks: ["fantasma"] } }))
    .rejects.toThrow();
});

test("a versão futura pode trazer arquivos de um formato ainda desconhecido", async () => {
  const bytes = zipSync({
    "manifest.json": strToU8('{"schemaVersion":42}'),
    "parts.json": strToU8("[]"),
  }, { level: 0 });
  const result = await readProject(bytes);
  expect(result.status).toBe("unsupported");
});

test("o diagnóstico preserva bytes mesmo quando um Buffer do Node é reutilizado", async () => {
  const original = zipSync({ "manifest.json": strToU8('{"schemaVersion":42}') }, { level: 0 });
  const input = Buffer.from(original);
  const result = await readProject(input);
  if (result.status !== "unsupported") throw new Error("Versão não detectada.");
  input.fill(0);
  expect([...result.bytes]).toEqual([...original]);
});

test("o manifesto futuro tem precedência sobre o método de compressão dos dados", async () => {
  const bytes = zipSync({
    "manifest.json": [strToU8('{"schemaVersion":42}'), { level: 0 }],
    "score.json": [strToU8("dados futuros"), { level: 6 }],
  });
  const result = await readProject(bytes);
  expect(result.status).toBe("unsupported");
});
