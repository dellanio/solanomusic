import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { countProject } from "../../src/workers/import/diff";
import { readXml } from "../../src/workers/import/xml";
import { writeXml } from "../../src/workers/export/xml";
import { controls } from "../../tests/workers/xml/controls";

// Sem argumentos de entrada. Somente controles internos entram nos artefatos.
const directory = "build/qa/xml";
mkdirSync(directory, { recursive: true });
const checks = [];
for (const [name, create] of Object.entries(controls)) {
  const project = create();
  const expected = countProject(project);
  for (const format of ["musicxml", "mxl"] as const) {
    const filename = name + "." + format;
    const { bytes, warnings } = writeXml(project, format);
    const concert = structuredClone(project);
    concert.layouts.view = "concert";
    assert.deepEqual(writeXml(concert, format).bytes, bytes, "Divergência de vistas em " + filename);
    writeFileSync(directory + "/" + filename, bytes);
    const { report } = readXml(bytes, expected);
    checks.push({ filename, expected, report, warnings });
    console.log("SM_XML", filename, bytes.length, "bytes", report.losses.length, "perdas");
  }
}
writeFileSync(directory + "/reabertura.json", JSON.stringify(checks, null, 2) + "\n");
