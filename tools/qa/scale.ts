import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { readProject, writeProject } from "../../src/core/archive";
import { local } from "./scale-local";
import { inspect, sizes, specimen, type Size } from "./scale-project";

async function archive(size: Size, revision: number) {
  const project = specimen(size, revision);
  const original = await inspect(project);
  assert.deepEqual(original.size, sizes[size]);
  const start = performance.now();
  const bytes = await writeProject(project);
  const written = performance.now();
  const restored = await readProject(bytes);
  const end = performance.now();
  if (restored.status !== "ok") throw new Error(restored.message);
  assert.deepEqual(await inspect(restored.project), original, "Arquivo reaberto com alterações.");
  return { ...original, archiveBytes: bytes.byteLength, writeMs: written - start, openMs: end - written };
}

type Local = Awaited<ReturnType<typeof local>>;
type Reading = Awaited<ReturnType<typeof archive>> | Awaited<ReturnType<Local["measure"]>>;
const count = process.argv[2] === "--quick" ? 1 : 30;
function summary(raw: number[]) {
  if (raw.length !== 30) return null;
  const sorted = raw.slice().sort((a, b) => a - b);
  return { p50: sorted[14], p95: sorted[28], max: sorted[29] };
}

const results: object[] = [];
mkdirSync("build/qa", { recursive: true });
const chrome = await local();
try {
  for (const size of ["small", "large"] as const) {
    for (const target of ["solano", "browser"] as const) {
      const rows: Reading[] = [];
      let error = "";
      for (let revision = 1; revision <= count; revision++) {
        try {
          const row = await (target === "solano" ? archive : chrome.measure)(size, revision);
          rows.push(row);
          if (revision % 5 === 0) console.log("SM-58 " + target + " " + size + " " + revision + "/" + count);
        } catch (e) {
          error = String(e).split("\n")[0]!.slice(0, 230);
          process.exitCode = 1;
          break;
        }
      }
      const stats = {
        size, target, valid: rows.length, error,
        writeMs: summary(rows.map(r => r.writeMs)), openMs: summary(rows.map(r => r.openMs)),
      };
      results.push({ ...stats, rows });
      console.log("SM-58 " + JSON.stringify({ ...stats, first: rows[0] }));
      writeFileSync("build/qa/scale.json", JSON.stringify({
        count, sizes, node: process.version, chrome: chrome.browser, bundle: chrome.bundle,
        method: {
          solano: "writeProject e readProject em Node. Verificação integral após medir.",
          browser: "save e loadScore em páginas distintas do mesmo contexto offline do Chrome. Nova sessão a cada revisão.",
          storedChars: "Comprimento UTF-16 do valor efetivamente salvo na chave da obra, lido após medir. Sem a chave ou o seletor de obra ativa.",
          integrity: "SHA-256 de todo o projeto normalizado, contagem de eventos, tipo de papel, vínculos e revisão.",
          scope: "Serialização e persistência isoladas do desenho. Sem o tempo de gerar a obra ou verificar a leitura.",
        }, results,
      }, null, 2) + "\n");
    }
  }
} finally {
  await chrome.close();
}
