import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { verify } from "./ucd.mjs";
import { selectEditorFile } from "./remontagem.mjs";
import table from "./ucd.json";

test("SM-61 as duas edições de codepoints mantêm bases independentes", () => {
  const file = "docs/qa/medicoes/origem-52549126472/fontkit-auditoria.json";
  const [data] = JSON.parse(readFileSync(file,"utf8")).inventory.data;
  expect(verify(data.version, data.blobs)).toMatchObject({unicode:"12.0.0", checked:13});
  const older = table.releases["1.2.1"];
  expect(verify("1.2.1", older.files)).toMatchObject({unicode:"8.0.0", checked:13});
  expect(() => verify("1.2.1", data.blobs)).toThrow(/Unicode/);
  expect(() => verify("1.3.0", {...data.blobs, "data/Blocks.txt":"incorreto"})).toThrow(/Unicode/);
  expect(() => verify("1.3.0", {...data.blobs, "data/extra.txt":"extra"})).toThrow(/Unicode/);
  expect(() => verify("1.2.0", {})).toThrow(/Unicode/);
});

test("SM-61 o kit conserva o aviso da revisão Unicode verificada", () => {
  const path = "tools/qa/licenses/unicode.txt";
  expect(selectEditorFile(path)).toBe(true);
  const bytes = readFileSync(path);
  const id = createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex");
  expect(id).toBe(table.license);
  expect(id).toBe("d7e7973c2fd6f2586a8999a69dc21e39af26be0f");
});
