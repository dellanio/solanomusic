import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { assessVersion } from "./legacy";

const batch = z.strictObject({
  kind: z.enum(["enc", "musx"]),
  version: z.string().trim().min(1).max(80),
  controls: z.array(z.strictObject({
    control: z.string().trim().min(1).max(80),
    authorized: z.boolean(), reference: z.boolean(), reviewed: z.boolean(), equal: z.boolean(),
    covered: z.array(z.string().trim().min(1).max(80)).max(64),
  })).max(2000),
});

// Um lote por versão. O relatório público não inclui códigos, versões livres ou arquivos.
export function summarizeBatch(input: unknown) {
  const result = batch.safeParse(input);
  if (!result.success) throw new Error("Lote inválido. Confira os campos e as autorizações.");
  const {kind, version, controls} = result.data;
  const report = assessVersion(kind, version, controls.map(row => ({...row, kind, version})));
  const {distinct, failures, missing, readyForReview, enabled} = report;
  return {kind, total: controls.length, distinct, failures, missing, readyForReview, enabled};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const report = summarizeBatch(JSON.parse(readFileSync(0, "utf8")));
    console.log(JSON.stringify(report, null, 2));
    if (!report.readyForReview) process.exitCode = 2;
  } catch {
    console.error("Lote inválido. Use uma ficha JSON por formato e versão.");
    process.exitCode = 1;
  }
}
