import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { inflateSync } from "node:zlib";
import { expect, test } from "vitest";
import { bundled, pack } from "./pdf-fonts";

test("SM-61 só aceitar a tabela completa e idêntica à usada no PDF de referência", () => {
  const dir = mkdtempSync(join(tmpdir(), "solano-tabela-"));
  const path = join(dir, "fontes.json");
  try {
    const embedded = pack();
    expect(pack(bundled)).toBe(embedded);
    const raw = inflateSync(Buffer.from(embedded, "base64"));
    expect(raw.length).toBe(2483425);
    expect(createHash("sha256").update(raw).digest("hex"))
      .toBe("35df2dfdfd2936c108ed4b3e9fbb1d435ff5dfbab23ac29a023d5f2306f10a41");
    writeFileSync(path, raw);
    expect(pack(path)).toBe(embedded);
    raw[raw.length - 2] ^= 1;
    writeFileSync(path, raw);
    expect(() => pack(path)).toThrow(/tabela/i);
    writeFileSync(path, "{}");
    expect(() => pack(path)).toThrow(/tabela/i);
    expect(() => pack(join(dir,"ausente"))).toThrow();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("SM-61 o editor e a prova recusam tabela local corrompida mesmo sem variável", () => {
  const dir = mkdtempSync(join(tmpdir(), "solano-orca-"));
  try {
    for (const name of ["node_modules", "tools"]) symlinkSync(resolve(name), join(dir, name), "junction");
    mkdirSync(join(dir, "build/fontes"), { recursive: true });
    writeFileSync(join(dir, "build/fontes/tabela-pdf.json"), "{}");
    const env = { ...process.env };
    delete env.SM61_TABELA_PDF;
    for (const [module, method] of [["pdf-fonts", "pack"], ["proof-glyphs", "glyphMap"]]) {
      const code = `import { ${method} } from './tools/qa/${module}.ts'; ${method}();`;
      const result = spawnSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", code],
        { cwd: dir, env, encoding: "utf8" });
      expect(result.stderr).toContain("Tamanho da tabela de PDF inválido");
      expect(result.status).toBe(1);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
