import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import { expect, test } from "vitest";
import { pack } from "./pdf-fonts";

test("SM-61 só aceitar a tabela completa e idêntica à usada no PDF de referência", () => {
  const dir = mkdtempSync(join(tmpdir(), "solano-tabela-"));
  const path = join(dir, "fontes.json");
  try {
    const embedded = pack();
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
