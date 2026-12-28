import { strToU8, zipSync } from "fflate";
import { expect, test } from "vitest";
import { inspectArchive } from "../../../src/workers/import/limits";
import { readXml } from "../../../src/workers/import/xml";
import { manifest, ornament } from "../xml/samples";

const root = "estudo/voz.xml";
const index = manifest(root);
const extra = strToU8("Referência sintética de aula");
const corpus = zipSync({ "META-INF/container.xml": index, [root]: ornament, "nota.txt": extra });
const exact = {
  maxBytes: corpus.length,
  maxExpandedBytes: index.length + ornament.length + extra.length,
  maxEntries: 3,
};

test("SM-43 · raiz, manifesto e anexo atingem as três cotas sem modificar os bytes recebidos", () => {
  const copy = corpus.slice();
  const result = inspectArchive(corpus, exact);
  expect(result.document).toEqual(ornament);
  expect(result.attachments).toBe(1);
  result.document.fill(0);
  expect(corpus).toEqual(copy);
  expect(readXml(corpus).report.result).toMatchObject({ measures: 2, grace: 1 });
});

test.each(["maxBytes", "maxExpandedBytes", "maxEntries"] as const)(
  "SM-43 · um único excesso de %s é 413, inclusive quando a diferença é um anexo",
  key => {
    const copy = corpus.slice();
    expect(() => inspectArchive(corpus, { [key]: exact[key] - 1 })).toThrow(expect.objectContaining({ status: 413 }));
    expect(corpus).toEqual(copy);
  },
);

test("SM-43 · um manifesto sem a raiz declarada falha em 422 mesmo se outra partitura estiver íntegra", () => {
  const data = zipSync({ "META-INF/container.xml": manifest("ausente.xml"), [root]: ornament });
  const original = data.slice();
  expect(() => readXml(data)).toThrow(expect.objectContaining({ status: 422 }));
  expect(data).toEqual(original);
});
