import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { checkInputs, checkReport, inventory, verifyCompiler } from "./coffee.mjs";

const snapshot = JSON.parse(readFileSync("docs/qa/medicoes/origem-52549126472/fontkit-auditoria.json", "utf8"));
const report = () => JSON.parse(readFileSync("docs/qa/medicoes/coffee-1.7.1.json", "utf8"));

test("SM-61 os 18 objetos são específicos por pacote e revisão", () => {
  const rows = inventory(snapshot);
  expect(rows).toHaveLength(18);
  expect(rows.filter(row => row.bare).map(row => row.name)).toEqual(["unicode-trie"]);
  expect(new Set(rows.filter(row => row.file === "index.js").map(row => row.expected)).size).toBe(2);
  const changed = structuredClone(snapshot);
  changed.inventory.packages.find(p => p.name === "unicode-trie").version = "0.3.2";
  expect(() => inventory(changed)).toThrow(/unicode-trie/);
});

test("SM-61 não compilar um leitor ou uma entrada fora da revisão", () => {
  expect(() => verifyCompiler(Buffer.from("module.exports = {}"))).toThrow(/compilador/i);
  const rows = inventory(snapshot);
  expect(() => checkInputs(rows, () => Buffer.from("x = 1"))).toThrow(/index\.coffee/);
});

test("SM-61 o registro dos dois pacotes confere cada saída e recusa omissões e trocas", () => {
  const rows = inventory(snapshot);
  expect(checkReport(rows, report())).toBe(18);
  for (const change of ["remover", "duplicar", "alterar", "trocar entrada", "modo"]) {
    const data = report();
    if (change === "remover") data.pop();
    if (change === "duplicar") data[1] = data[0];
    if (change === "alterar") data[0].actual = data[1].actual;
    if (change === "trocar entrada") data[0].source = data[1].source;
    if (change === "modo") data[0].bare = !data[0].bare;
    expect(() => checkReport(rows, data), change).toThrow(/reprodução/i);
  }
});
