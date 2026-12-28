import { strToU8, strFromU8, zipSync } from "fflate";
import { expect, it } from "vitest";
import { inspectArchive } from "../../../src/workers/import/limits";
import { readXml } from "../../../src/workers/import/xml";
import { bundle, manifest, plain } from "./samples";

const invalid = expect.objectContaining({ status: 422 });
const excessive = expect.objectContaining({ status: 413 });

it("abre só a raiz indicada no manifesto e aceita o limite inclusivo", () => {
  const input = bundle(plain);
  const result = inspectArchive(input, { maxBytes: input.length });
  expect(result.format).toBe("mxl");
  expect(result.document).toEqual(plain);
  expect(inspectArchive(plain).format).toBe("musicxml");
});

it("limita entrada, descompressão acumulada e quantidade de membros antes da leitura", () => {
  const input = bundle(plain);
  expect(() => inspectArchive(input, { maxBytes: input.length - 1 })).toThrow(excessive);
  expect(() => inspectArchive(input, { maxExpandedBytes: plain.length })).toThrow(excessive);
  expect(() => inspectArchive(input, { maxEntries: 2 })).toThrow(excessive);
});

it.each([
  zipSync({ "part.xml": plain }),
  zipSync({ "META-INF/container.xml": manifest("ausente.xml"), "outra.xml": plain }),
  zipSync({ "META-INF/container.xml": strToU8('<a><rootfile full-path="a.xml"/></a>'), "a.xml": plain }),
  bundle(plain, "../a.xml"),
  bundle(plain, "https://example.invalid/a.xml"),
  bundle(plain, "pasta\\a.xml"),
  bundle(plain).slice(0, -2),
].map(data => [data] as const))("recusa manifesto, caminho ou contêiner inválido (%#)", input => {
  expect(() => inspectArchive(input)).toThrow(invalid);
});

it("não confia em CRC ou tamanho declarado pelo ZIP", () => {
  const stored = zipSync({ "META-INF/container.xml": manifest("x.xml"), "x.xml": plain }, { level: 0 });
  const start = strFromU8(stored, true).indexOf("<score-partwise");
  expect(start).toBeGreaterThan(0);
  stored[start + 1] = 88;
  expect(() => inspectArchive(stored)).toThrow(invalid);
  const compressed = bundle(plain);
  const view = new DataView(compressed.buffer, compressed.byteOffset, compressed.byteLength);
  const central = view.getUint32(compressed.length - 6, true);
  view.setUint32(central + 24, 0x7fffffff, true);
  expect(() => inspectArchive(compressed)).toThrow(excessive);
});

it("impede XML externo, entidades, bytes ilegais e aninhamento excessivo", () => {
  const external = '<!DOCTYPE score-partwise [<!ENTITY x SYSTEM "file:///secreto">]>';
  const source = strFromU8(plain);
  expect(() => readXml(strToU8(external + source))).toThrow(invalid);
  expect(() => readXml(strToU8('<!DOCTYPE score-partwise SYSTEM "https://example.invalid/x">' + source))).toThrow(invalid);
  expect(() => readXml(new Uint8Array([0xff, ...plain]))).toThrow(invalid);
  expect(() => readXml(strToU8("<x>".repeat(100) + "</x>".repeat(100)))).toThrow(excessive);
  expect(() => readXml(strToU8(source.replace("</part>", "")))).toThrow(invalid);
});
