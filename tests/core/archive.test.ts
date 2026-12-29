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

test("SM-58 o formato 2 aceita dados comprimidos e mantém o manifesto inspecionável",async()=>{
  const files=unzipSync(await writeProject(ensemble));
  const info=JSON.parse(strFromU8(files["manifest.json"]!));
  const header=strToU8(JSON.stringify({...info,schemaVersion:2}));
  const data=zipSync({...files,"manifest.json":[header,{level:0}]},{level:6});
  expect(await readProject(data)).toEqual({status:"ok",project:ensemble});
  const wrong=structuredClone(info);
  wrong.files["score.json"].size++;
  const broken=zipSync({...files,"manifest.json":[strToU8(JSON.stringify({...wrong,schemaVersion:2})),{level:0}]},{level:6});
  await expect(readProject(broken)).rejects.toThrow(/integridade|tamanho/i);
  const packedV1=zipSync({...files,"manifest.json":[files["manifest.json"]!,{level:0}]},{level:6});
  await expect(readProject(packedV1)).rejects.toThrow(/formato 1/i);
});

test("SM-58 interrompe expansão excessiva antes de criar a obra",async()=>{
  const files=unzipSync(await writeProject(ensemble));
  const info=JSON.parse(strFromU8(files["manifest.json"]!));
  const data=zipSync({...files,"score.json":new Uint8Array(16*1024*1024),
    "manifest.json":[strToU8(JSON.stringify({...info,schemaVersion:2})),{level:0}]},{level:1});
  expect(data.byteLength).toBeLessThan(1024*1024);
  await expect(readProject(data)).rejects.toThrow(/cota|tamanho|16 MiB/i);
});
