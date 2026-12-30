import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { cpSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { verifyKit } from "./remontagem.mjs";

const [kit, candidate, ...flags] = process.argv.slice(2);
const local = flags.length === 1 && flags[0] === "--dependencias-locais";
assert(kit && candidate && (local || !flags.length), "Informe o kit e o módulo recomposto.");
assert(local ? !process.env.CI && !process.env.GITHUB_ACTIONS : process.env.CI === "true",
  "Fora do CI use --dependencias-locais. No CI instale as dependências do kit.");
verifyKit(resolve(kit));
const rebuilt = readFileSync(candidate);
assert(rebuilt.length > 0, "O módulo recomposto está vazio.");
const marker = "SM-61-" + randomUUID();
const digest = bytes => createHash("sha256").update(bytes).digest("hex");

function notices(file) {
  const text = readFileSync(file, "utf8").match(/<pre id="licencas" hidden>([\s\S]*?)<\/pre>/)?.[1];
  assert(text?.includes("@breezystack/lamejs@1.2.7") && text.includes("GNU LESSER GENERAL PUBLIC LICENSE")
    && text.includes("GNU GENERAL PUBLIC LICENSE"), "Avisos incompletos em " + file);
  return digest(text);
}

async function download(browser, file, expected) {
  const page = await browser.newPage({ offline: true, viewport: { width: 1440, height: 960 } });
  const errors = [];
  let hits = 0;
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {
    if (message.type() === "info" && message.text() === marker) hits++;
  });
  const click = name => page.getByRole("button", { name, exact: true }).first().click();
  try {
    await page.goto(pathToFileURL(file).href);
    await page.locator(".staff svg").first().waitFor();
    assert.equal(await page.evaluate(() => navigator.onLine), false);
    await click("Exportar");
    await page.getByLabel(/Aceitar.*síntese/).check();
    assert.equal(hits, 0);
    const [result] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), click(/^Baixar MP3,/)]);
    assert.match(result.suggestedFilename(), /^Estudos de ritmo.*grade.*\.mp3$/i);
    const bytes = readFileSync(await result.path());
    const audio = await page.evaluate(async data => {
      const context = new OfflineAudioContext(2, 44100, 44100);
      const buffer = await context.decodeAudioData(Uint8Array.from(atob(data), c => c.charCodeAt(0)).buffer);
      const peaks = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
        buffer.getChannelData(i).reduce((max, sample) => Math.max(max, Math.abs(sample)), 0));
      return { seconds: buffer.duration, peaks };
    }, bytes.toString("base64"));
    assert.equal(audio.peaks.length, 2);
    assert(audio.peaks.every(peak => Number.isFinite(peak) && peak > 0.001), "Áudio sem sinal estéreo.");
    assert.deepEqual(errors, []);
    assert.equal(hits, expected, "O construtor do codec não corresponde ao HTML ensaiado.");
    return { bytes, hits, audio };
  } finally {
    await page.close();
  }
}

const work = mkdtempSync(join(tmpdir(), "solano-remontagem-"));
const editor = join(work, "editor");
const modules = join(editor, "node_modules");
const run = (cmd, ...args) => execFileSync(cmd, args, {
  cwd: editor, stdio: ["ignore", 2, 2], timeout: 300000,
  env: { PATH: process.env.PATH, HOME: work, CI: "true" },
});
try {
  cpSync(join(kit, "editor"), editor, { recursive: true });
  if (local) {
    cpSync(resolve(import.meta.dirname, "../../node_modules"), modules, {
      recursive: true, verbatimSymlinks: true,
      filter: path => !/[/\\]\.vite(?:-temp)?$/.test(path),
    });
  } else {
    run("npm", "ci", "--ignore-scripts", "--engine-strict", "--no-audit", "--no-fund");
  }
  const entry = join(modules, "@breezystack/lamejs/dist/lamejs.js");
  assert.equal(realpathSync(entry), entry, "A entrada ES deve estar na cópia descartável.");
  assert(rebuilt.equals(readFileSync(entry)), "A reconstrução diverge do módulo instalado.");
  const { chromium } = createRequire(join(editor, "package.json"))("playwright-core");
  const browser = await chromium.launch(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
  try {
    const build = async expected => {
      run(join(modules, ".bin/vitest"), "run", "tests/workers/audio/encode.test.ts");
      run("npm", "run", "build");
      const html = join(editor, "dist/index.html");
      const licenses = notices(html);
      assert.equal(notices(join(editor, "build/press/index.html")), licenses);
      return { ...await download(browser, html, expected), licenses, html: digest(readFileSync(html)) };
    };
    const original = await build(0);
    // O marcador só é emitido quando a exportação realmente constrói o codificador.
    writeFileSync(join(modules, "@breezystack/lamejs/dist/recomposto.js"), rebuilt, { flag: "wx" });
    writeFileSync(entry, `import { Mp3Encoder as Encoder } from "./recomposto.js";
export { default, WavHeader } from "./recomposto.js";
export class Mp3Encoder extends Encoder {
  constructor(...args) { super(...args); console.info("${marker}"); }
}
`);
    const adapted = await build(1);
    assert.notEqual(original.html, adapted.html);
    assert.equal(original.licenses, adapted.licenses);
    assert(original.bytes.equals(adapted.bytes), "A remontagem alterou os bytes do MP3.");
    console.log(JSON.stringify({
      ok: true, local, browser: browser.version(), codecSha256: digest(rebuilt),
      editorSha256: [original.html, adapted.html], noticesSha256: adapted.licenses,
      markerHits: [original.hits, adapted.hits], mp3Sha256: digest(adapted.bytes),
      mp3Bytes: adapted.bytes.length, ...adapted.audio,
    }));
  } finally {
    await browser.close();
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
