import { expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { verifyHistory } from "./conferir.mjs";

const report = JSON.parse(readFileSync("docs/qa/medicoes/origem-52549126472/fontkit-auditoria.json", "utf8"));
const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));

test("SM-61 a prova histórica exige reprovação exata e ausência do pacote no editor", () => {
  verifyHistory(report, lock);
  for (const change of [{ok:true}, {isolated:false}, {differences:[]}, {bundles:[]}, {tables:[]}])
    expect(() => verifyHistory({...report,...change}, lock)).toThrow();
  expect(() => verifyHistory(report, {packages:{"node_modules/x/node_modules/@pdf-lib/fontkit":{}}})).toThrow();
});
