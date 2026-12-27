import { chromium } from "playwright-core";
import { expect, test } from "vitest";
import ensemble from "../fixtures/ensemble.json";
import { auditHeads, hitTest, type Head } from "../../src/layout/probe";

type Box = Omit<Head, "eventId">;
type Sample = { heads: Head[]; glyphs: Box[]; label: string; ms: number; bytes: number };
declare global {
  interface Window {
    renderFixture: (score: typeof ensemble.score, options: { zoom: number; width: number }) => Sample;
  }
}

test("SM-07: cabeças reais no SVG do VexFlow coincidem com a seleção", async () => {
  const browser = await chromium.launch(process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {channel: "chrome"});
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 2000 } });
    await page.setContent('<!doctype html><meta charset="utf-8"><div id="output"></div>');
    await page.addScriptTag({ path: "node_modules/vexflow/build/cjs/vexflow-bravura.js" });
    await page.addScriptTag({ path: "tests/layout/vexflow.fixture.js" });
    await page.evaluate(async () => { await document.fonts.ready; });

    const ids = ["n0", "n1", "n2", "n3", "n4", "n5"];
    for (const width of [640, 420]) {
      for (const zoom of [1, 2]) {
        const render = () => page.evaluate(({ score, options }) => window.renderFixture(score, options),
          { score: ensemble.score, options: { width, zoom } });
        const sample = await render();
        expect(sample.label).toContain("Lá");
        expect(sample.label).toContain("C");
        expect(sample.glyphs).toHaveLength(ids.length);
        expect(auditHeads(ids, sample.heads)).toEqual([]);
        const hits = sample.glyphs.map(b => hitTest(sample.heads, b.left + b.width / 2, b.top + b.height / 2));
        expect(hits).toEqual(ids);

        const times: number[] = [];
        for (let i = 0; i < 30; i++) {
          const result = await render();
          expect(auditHeads(ids, result.heads)).toEqual([]);
          times.push(result.ms);
        }
        times.sort((a, b) => a - b);
        console.info("SM-07", JSON.stringify({
          chrome: browser.version(), width, zoom, hits: hits.length, bytes: sample.bytes,
          medianMs: (times[14]! + times[15]!) / 2, p95Ms: times[28],
        }));
      }
    }
  } finally {
    await browser.close();
  }
}, 60_000);
