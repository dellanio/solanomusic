import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { verifiedBundle } from "./reference-bundle";

const sample = "Referência de teste";
const digest = createHash("sha256").update(sample).digest("hex");
const folders: string[] = [];
function file() {
  const dir = mkdtempSync(join(tmpdir(), "sm07-"));
  folders.push(dir);
  return join(dir, "referencia.js");
}
afterEach(() => {
  for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true });
});

test("SM-07 · repetir 503 e tempo esgotado, depois ler a cópia verificada sem rede", async () => {
  const path = file();
  const request = vi.fn<() => Promise<Response>>()
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockRejectedValueOnce(new DOMException("Demora", "TimeoutError"))
    .mockResolvedValueOnce(new Response(sample));
  expect(await verifiedBundle(path, digest, request, 0)).toBe(sample);
  expect(readFileSync(path, "utf8")).toBe(sample);
  expect(await verifiedBundle(path, digest, request, 0)).toBe(sample);
  expect(request).toHaveBeenCalledTimes(3);
});

test("SM-07 · rejeitar alteração na rede e na cópia antes de usar o JS", async () => {
  const path = file();
  const request = vi.fn(async () => new Response("incompatível"));
  await expect(verifiedBundle(path, digest, request, 0)).rejects.toThrow(/integridade/);
  expect(() => readFileSync(path)).toThrow(/ENOENT/);
  writeFileSync(path, "alterada");
  await expect(verifiedBundle(path, digest, request, 0)).rejects.toThrow(/integridade/);
  expect(request).toHaveBeenCalledTimes(1);
});

test.each([[404, 1], [503, 3]])("SM-07 · limitar tentativas em HTTP %d", async (status, calls) => {
  const request = vi.fn(async () => new Response(null, { status }));
  await expect(verifiedBundle(file(), digest, request, 0)).rejects.toThrow(String(status));
  expect(request).toHaveBeenCalledTimes(calls);
});
