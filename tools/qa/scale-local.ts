import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import { build } from "vite";
import { sizes, type Size } from "./scale-project";
import type { store, reopen } from "./scale-page";

export async function local() {
  const output = await build({
    configFile: false, publicDir: false, logLevel: "error",
    build: { write: false, minify: true, target: "es2022", lib: {
      entry: resolve("tools/qa/scale-page.ts"), formats: ["iife"], name: "Scale",
    } },
  });
  const bundle = Array.isArray(output) ? output[0] : output;
  if (!bundle || !("output" in bundle)) throw new Error("Não foi possível preparar a prova local.");
  const script = bundle.output.find(item => item.type === "chunk" && item.isEntry);
  if (!script || script.type !== "chunk") throw new Error("Falta o código de armazenamento.");

  mkdirSync("build/qa", { recursive: true });
  const host = resolve("build/qa/scale-host.html");
  writeFileSync(host, '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Prova local</title></html>');
  const browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" },
  );
  return {
    browser: browser.version(), bundle: createHash("sha256").update(script.code).digest("hex"),
    async measure(size: Size, revision: number) {
      const context = await browser.newContext({ offline: true });
      try {
        async function openPage() {
          const page = await context.newPage();
          await page.goto(pathToFileURL(host).href);
          await page.addScriptTag({ content: script.code });
          return page;
        }
        const first = await openPage();
        const written: Awaited<ReturnType<typeof store>> = await first.evaluate(
          "Scale.store(" + JSON.stringify(size) + "," + revision + ")",
        );
        await first.close();
        const second = await openPage();
        const read: Awaited<ReturnType<typeof reopen>> = await second.evaluate(
          "Scale.reopen(" + JSON.stringify(written.id) + ")",
        );
        assert.deepEqual(written.expected.size, sizes[size]);
        assert.deepEqual(read.result, written.expected, "O conteúdo local divergiu após fechar a página.");
        assert.equal(read.current, written.id);
        assert.equal(read.revision, revision);
        assert.deepEqual(read.items, [written.title]);
        assert.ok(written.storedChars > 0, "O registro local não foi encontrado.");
        return { ...read.result, storedChars: written.storedChars, writeMs: written.saveMs, openMs: read.openMs };
      } finally {
        await context.close();
      }
    },
    close: () => browser.close(),
  };
}
