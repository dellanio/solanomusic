import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { compare, transform } from "./dfa.mjs";

test("SM-61 a transformação de dfa aceita só a fonte conferida", () => {
  expect(() => transform(Buffer.from("export default class StateMachine {}"))).toThrow(/fonte/i);
});

test("SM-61 a prova de dfa distingue o objeto recomposto da execução histórica", () => {
  const record = JSON.parse(readFileSync("docs/qa/medicoes/dfa-1.2.0.json", "utf8"));
  expect(compare(record)).toBe(true);
  for (const key of ["source", "actual", "sha256", "method", "size"]) {
    expect(() => compare({...record, [key]: "alterado"}), key).toThrow(/dfa/i);
  }
});
