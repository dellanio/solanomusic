import { expect, test } from "vitest";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { editorSource, prepare, selectEditorFile, verifyKit } from "./remontagem.mjs";

test("SM-61 · a seleção do editor exclui dados, configurações locais e arquivos de agente", () => {
  for (const path of ["src/web/App.tsx", "src/press/index.html", "src/layout/printable.json",
    "tools/qa/licenses/LGPL-3.0.txt", "tools/documentacao/fontes/lora/Lora_400Regular.ttf",
    "tests/workers/audio/encode.test.ts", "tests/fixtures/ensemble.json", "package-lock.json"]) {
    expect(selectEditorFile(path), path).toBe(true);
  }
  for (const path of [".env", ".agents/config.ts", ".claude/skills.ts", ".codex/notes.ts",
    "src/web/.env.production", "src/web/local.key", "src/web/../../admin.ts", "src/conta.json",
    "src/privada.solano", "src/banco.sf2", "src/web/privada.mp3", "build/qa/index.html",
    "src/../secret.ts", "src/a\\b.ts", "tests/fixtures/outro.json", "tools/qa/licenses/minha.txt"]) {
    expect(selectEditorFile(path), path).toBe(false);
  }
});

test("SM-61 · fontes do editor têm identidade Git e bytes verificados", () => {
  const { revision, files } = editorSource();
  expect(revision).toMatch(/^[0-9a-f]{40}$/);
  const names = Object.keys(files);
  expect(names.length).toBeGreaterThan(100);
  expect(names.every(selectEditorFile)).toBe(true);
  for (const path of ["LICENSE", "vite.config.ts", "vite.press.ts", "src/workers/audio/encode.ts",
    "src/press/index.html", "tools/qa/pdf-fonts.ts", "tools/qa/licenses.ts"]) expect(names).toContain(path);
  expect(files["src/workers/audio/encode.ts"].toString()).toContain("@breezystack/lamejs");
});

test("SM-61 · recusar fontes incompletas e manter intacto um destino existente", () => {
  const temp = mkdtempSync(join(tmpdir(), "sm61-prova-"));
  try {
    const output = join(temp, "saida");
    writeFileSync(join(temp, "LICENSE"), "origem errada");
    expect(() => prepare(temp, output)).toThrow(/commit|origem|fonte/i);
    expect(existsSync(output)).toBe(false);
    writeFileSync(output, "conservar");
    expect(() => prepare(temp, output)).toThrow();
    expect(readFileSync(output, "utf8")).toBe("conservar");
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

test("SM-61 · uma lista de resumos criada pelo próprio destinatário não atesta a origem", () => {
  const temp = mkdtempSync(join(tmpdir(), "sm61-manifesto-"));
  try {
    writeFileSync(join(temp, "LEIA-ME.md"), "incompleto");
    const sha = createHash("sha256").update("incompleto").digest("hex");
    writeFileSync(join(temp, "SHA256SUMS"), sha + "  LEIA-ME.md\n");
    expect(() => verifyKit(temp)).toThrow();
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});
