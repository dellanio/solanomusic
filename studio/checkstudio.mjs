import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { readMidi } from "../src/workers/import/midi.ts";
import { readXml } from "../src/workers/import/xml.ts";

for (const [i, parts] of [4, 3, 3].entries()) {
  for (const [ext, read] of [["mid", readMidi], ["xml", readXml]]) {
    const bytes = new Uint8Array(readFileSync("/tmp/st" + i + "." + ext));
    const { result } = read(bytes).report;
    assert.equal(result.parts, parts);
    assert.equal(result.percussion, 16);
    if (ext === "xml") assert.equal(result.measures, 4);
    console.log(ext, i, result.parts, result.measures, result.notes, result.ties);
  }
}
