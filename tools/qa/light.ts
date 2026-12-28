import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { build } from "vite";
import { parseProject, type Project } from "../../src/core/archive";
import { fraction } from "../../src/core/time";
import { audioPlan } from "../../src/core/play/plan";
import { reference } from "../../tests/workers/audio/sample";

// 1.440 compassos de pauta, 80 com seis pulsos e 1.360 com sete.
// Cada compasso soma oito colcheias. A semínima a 96 resulta em 300 s.
function medium(): Project {
  const p = reference(120);
  const originals = p.score.parts;
  const parts = [...originals, ...structuredClone(originals)];
  let serial = 0;
  for (const [staff, part] of parts.entries()) {
    part.id = "part-" + staff;
    for (const [i, bar] of part.measures.entries()) {
      const source = bar.voices[0]!.events[0]!;
      assert.equal(source.kind, "note");
      const midi = source.midi;
      bar.id = "m-" + staff + "-" + i;
      const count = i * 12 + staff < 80 ? 6 : 7;
      let cursor = 0;
      bar.voices = [{
        id: "voice-" + bar.id,
        events: Array.from({ length: count }, (_, n) => {
          const length = n < 2 * count - 8 ? 1 : 2;
          const start = fraction(cursor, 8);
          cursor += length;
          return { kind: "note" as const, id: "note-" + ++serial, midi, start, duration: fraction(length, 8) };
        }),
      }];
    }
  }
  p.score.parts = parts;
  p.layouts.breaks = [parts[0]!.measures[0]!.id];
  assert.equal(serial, 10000);
  return parseProject(p);
}

// O script observa chamadas reais do Web Audio. O navegador conserva o
// relógio de áudio, os osciladores, os ganhos, os temporizadores e a saída.
const observer = String.raw`
const metrics = {
  starts: 0, stops: 0, cursors: 0, late: 0, duplicateStops: 0, minimumLeadMs: Infinity,
  maximumLateMs: 0, clockSeconds: 0, elapsedMs: 0, finished: false, error: "",
};
window.metrics = metrics;
const running = new WeakSet();
const start = OscillatorNode.prototype.start;
const stop = OscillatorNode.prototype.stop;
const close = AudioContext.prototype.close;
let origin = null;
OscillatorNode.prototype.start = function (when) {
  const lead = (when - this.context.currentTime) * 1000;
  if (origin === null) origin = when;
  metrics.minimumLeadMs = Math.min(metrics.minimumLeadMs, lead);
  if (lead < 0) {
    metrics.late++;
    metrics.maximumLateMs = Math.max(metrics.maximumLateMs, -lead);
  }
  running.add(this);
  metrics.starts++;
  return start.call(this, when);
};
OscillatorNode.prototype.stop = function (when) {
  if (!running.delete(this)) metrics.duplicateStops++;
  metrics.stops++;
  return stop.call(this, when);
};
AudioContext.prototype.close = function () {
  metrics.clockSeconds = this.currentTime - origin;
  return close.call(this);
};
document.querySelector("button").onclick = () => {
  const begin = performance.now();
  try {
    SolanoAudio.play(window.fixture, 0.5, id => {
      if (id) metrics.cursors++;
      else {
        metrics.elapsedMs = performance.now() - begin;
        metrics.finished = true;
      }
    }, 0, { light: true });
  } catch (e) {
    metrics.error = String(e);
    metrics.finished = true;
  }
};
`;

const project = medium();
const plan = audioPlan(project, { light: true, scope: "current" });
assert.equal(plan.seconds, 300);
assert.equal(plan.notes.length, 10000);
const cursors = new Set(plan.notes.map(n => n.start)).size;
const result = await build({
  configFile: false, publicDir: false, logLevel: "error",
  build: {
    write: false, minify: false, target: "es2022",
    lib: { entry: resolve("src/web/playback.ts"), name: "SolanoAudio", formats: ["iife"] },
  },
});
const bundle = Array.isArray(result) ? result[0] : result;
if (!bundle || !("output" in bundle)) throw new Error("Não foi possível preparar o reprodutor.");
const script = bundle.output.find(item => item.type === "chunk" && item.isEntry);
if (!script || script.type !== "chunk") throw new Error("Entrada do reprodutor ausente.");

const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" }),
  args: ["--autoplay-policy=no-user-gesture-required"],
});
try {
  const context = await browser.newContext({ offline: true });
  const page = await context.newPage();
  const session = await context.newCDPSession(page);
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.setContent('<html lang="pt-BR"><button>Ouvir</button></html>');
  await page.addScriptTag({ content: script.code });
  await page.evaluate(value => { (window as Window & { fixture?: Project }).fixture = value; }, project);
  await page.addScriptTag({ content: observer });
  const memory = async () => {
    const heap = await session.send("Runtime.getHeapUsage");
    return { usedBytes: heap.usedSize, totalBytes: heap.totalSize, backingBytes: heap.backingStorageSize };
  };
  await session.send("HeapProfiler.collectGarbage");
  const baseline = await memory();
  const samples = [];
  const began = Date.now();
  await page.getByRole("button", { name: "Ouvir" }).click();
  while (!await page.evaluate("window.metrics.finished")) {
    if (errors.length) throw new Error(errors.join("\n"));
    if (Date.now() - began > 345000) throw new Error("O relógio de áudio não concluiu os cinco minutos.");
    samples.push({ ms: Date.now() - began, ...await memory() });
    if (samples.length % 6 === 0) console.log("Áudio leve · " + await page.evaluate("window.metrics.starts") + " ataques");
    await page.waitForTimeout(5000);
  }
  const metrics = await page.evaluate("window.metrics");
  await session.send("HeapProfiler.collectGarbage");
  const after = await memory();
  const report = {
    browser: browser.version(), offline: true, staves: 12, measures: 120, events: 10000, seconds: 300, cursors,
    metrics, errors,
    jsHeap: { baseline, peakBytes: Math.max(...samples.map(sample => sample.usedBytes)), after, samples },
    scope: "Agendamento Web Audio e heap JavaScript em Chromium headless. Escuta e aparelho físico não avaliados.",
  };
  mkdirSync("build/qa", { recursive: true });
  writeFileSync("build/qa/light.json", JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({ metrics, baseline, peakBytes: report.jsHeap.peakBytes, after, errors }));
  assert.deepEqual(errors, []);
  assert.equal(metrics.error, "");
  assert.equal(metrics.starts, 10000);
  assert.equal(metrics.stops, 10000);
  assert.equal(metrics.duplicateStops, 0);
  assert.equal(metrics.cursors, cursors);
  assert.ok(Math.abs(metrics.clockSeconds - 300) < 0.3, "Duração divergente no relógio do Web Audio.");
  assert.equal(metrics.late, 0, "Houve ataques agendados após o instante previsto.");
} finally {
  await browser.close();
}
