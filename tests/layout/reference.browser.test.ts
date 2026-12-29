import { chromium } from "playwright-core";
import { expect, test } from "vitest";
import ensemble from "../fixtures/ensemble.json";
import { auditHeads, hitTest, type Head } from "../../src/layout/probe";

const url = "https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/releases/download/3.0.0/opensheetmusicdisplay.min.js";
const digest = "3243eec54a0798c0d848ed2344082ec1c74a4bdb076bbbb9a195aeb1c6404ebd";

// Dependência apenas da comparação, nunca carregada no produto.
async function referenceBundle() {
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error("OSMD indisponível: " + response.status);
  const data = await response.arrayBuffer();
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  expect(Array.from(hash, x => x.toString(16).padStart(2, "0")).join("")).toBe(digest);
  return new TextDecoder().decode(data);
}

type Sample = { heads: Head[]; hits: Head[]; ms: number; bytes: number };
declare global {
  interface Window {
    reference: (score: typeof ensemble.score, width: number, zoom: number) => Promise<Sample>;
  }
}

test("SM-07: comparar a leitura MusicXML do OSMD com os IDs de F02", async () => {
  const content = await referenceBundle();
  const browser = await chromium.launch(process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {channel: "chrome"});
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 2300 } });
    await page.setContent('<!doctype html><meta charset="utf-8"><div id="output"></div>');
    await page.addScriptTag({ content });
    await page.addScriptTag({ path: "tests/layout/osmd.fixture.js" });
    const expected = ["n0", "n1", "n2", "n3", "n4", "n5"];
    for (const width of [640, 420]) {
      for (const zoom of [1, 2]) {
        const render = () => page.evaluate(args => window.reference(args.score, args.width, args.zoom),
          { score: ensemble.score, width, zoom });
        const sample = await render();
        expect(auditHeads(expected, sample.heads)).toEqual([]);
        expect(sample.hits.map(b => hitTest(sample.heads, b.left + b.width / 2, b.top + b.height / 2)))
          .toEqual(expected);
        const times: number[] = [];
        for (let i = 0; i < 30; i++) {
          const result = await render();
          expect(auditHeads(expected, result.heads)).toEqual([]);
          times.push(result.ms);
        }
        times.sort((a, b) => a - b);
        console.info("OSMD", JSON.stringify({ chrome: browser.version(), width, zoom,
          hits: sample.hits.length, bytes: sample.bytes, medianMs: (times[14]! + times[15]!) / 2, p95Ms: times[28] }));
      }
    }
  } finally {
    await browser.close();
  }
}, 90000);
