import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, type Browser, type CDPSession, type Page } from "playwright-core";
import { medium } from "./medium";
import { observer } from "./performance-observer";
import { summarize, type Trial } from "./performance-stats";

const html = resolve("dist/index.html");
const url = pathToFileURL(html).href;
const artifact = createHash("sha256").update(readFileSync(html)).digest("hex");
const entry = JSON.stringify({ project: medium(true), updated: 0 });
const storageKey = "solano:obra:qa-media";
const seed = `(() => {
  if (location.protocol !== "file:" || sessionStorage.getItem("qa-media-inicializada")) return;
  const start = performance.now();
  localStorage.setItem("${storageKey}", ${JSON.stringify(entry)});
  localStorage.setItem("solano:atual", "qa-media");
  sessionStorage.setItem("qa-media-inicializada", "1");
  window.fixtureMs = performance.now() - start;
})();`;

// Um contexto isolado por par. A primeira abertura recebe dados sintéticos
// antes do script do editor. A reabertura depende unicamente do salvamento real.
type Reading = Trial & {
  phase: "cold" | "warm";
  rawOpenMs: number;
  seedMs: number;
  drawMs: number;
  heapBefore: number;
  heapOpen: number;
  heapEdited: number;
  heapAfterGc: number;
  nodesOpen: number;
  nodesEdited: number;
};

async function memory(cdp: CDPSession) {
  const [heap, dom] = await Promise.all([
    cdp.send("Runtime.getHeapUsage"), cdp.send("Memory.getDOMCounters"),
  ]);
  return { bytes: heap.usedSize, nodes: dom.nodes };
}

async function measure(page: Page, cdp: CDPSession, width: number, run: number, previous?: string) {
  const before = await memory(cdp);
  if (previous) {
    await page.reload({ waitUntil: "load" });
  } else {
    await page.addInitScript({ content: seed });
    await page.goto(url, { waitUntil: "load" });
  }
  const seeded = await page.evaluate("typeof window.fixtureMs === 'number'");
  assert.equal(seeded, !previous, "A obra deve ser preparada somente antes da primeira abertura.");
  assert.equal(await page.evaluate("localStorage.getItem('solano:atual')"), "qa-media", "Obra local ausente.");
  await page.waitForFunction("window.qa?.openAt > 0");
  assert.equal(await page.evaluate("innerWidth"), width);
  const ready = await page.evaluate("window.qa.readyId");
  assert.equal(ready, previous ?? "note-1", "A primeira posição da revisão não foi reaberta.");
  const opened = await memory(cdp);
  const index = previous ? 1 : 0;
  if (index) await page.keyboard.press("ArrowRight");
  const old = await page.evaluate("window.qa.prepare(" + index + ")");
  assert.equal(old, "note-" + (index + 1), "A pausa de entrada não está visível.");
  await page.keyboard.press(index ? "e" : "g");
  await page.locator(".pitch-preview").waitFor({ state: "visible" });
  await page.locator(".pitch-preview").focus();
  await page.keyboard.press("Enter");
  await page.waitForFunction("window.qa.visibleAt !== null && window.qa.writeAt !== null");
  const edited = await memory(cdp);
  const result = await page.evaluate("({...window.qa, ...window.qa.verify(), seedMs: window.fixtureMs || 0})");
  assert.equal(result.visible, true, "A nota salva não está visível na pauta.");
  assert.equal(result.persisted, true, "A altura ou a revisão lida do armazenamento é diferente da inserida.");
  await cdp.send("HeapProfiler.collectGarbage");
  const retained = await memory(cdp);
  const row: Reading = {
    phase: previous ? "warm" : "cold", run,
    rawOpenMs: result.openAt, seedMs: result.seedMs, openMs: result.openAt - result.seedMs,
    drawMs: result.drawAt - result.start, noteMs: result.visibleAt - result.start,
    saveMs: result.writeAt - result.start, visible: result.visible, persisted: result.persisted,
    heapBefore: before.bytes, heapOpen: opened.bytes, heapEdited: edited.bytes, heapAfterGc: retained.bytes,
    nodesOpen: opened.nodes, nodesEdited: edited.nodes,
  };
  if (run === 1) {
    await page.screenshot({ path: "build/qa/performance-" + width + "-" + row.phase + ".png", animations: "disabled" });
  }
  return { row, shownId: String(result.shownId) };
}

async function audit(browser: Browser, width: number) {
  const viewport = { width, height: width === 360 ? 800 : 960 };
  const rows: Reading[] = [];
  const errors: string[] = [];
  const path = "build/qa/performance-" + width;
  function save() {
    const cold = summarize(rows.filter(row => row.phase === "cold"), width);
    const warm = summarize(rows.filter(row => row.phase === "warm"), width);
    const report = {
      viewport, headless: true, browser: browser.version(), offline: true, artifact, fixtureBytes: Buffer.byteLength(entry),
      project: { staves: 12, measures: 120, events: 10000 },
      method: {
        openMs: "Navegação local até o primeiro compasso visível com fontes prontas em dois quadros. Exclui a semeadura medida.",
        noteMs: "Enter de confirmação até o segundo quadro com o mesmo novo glifo à vista, confirmado pelo ID da nota gravada.",
        saveMs: "Enter até o retorno de localStorage.setItem da obra. Conferência do valor após a pintura e da primeira edição após recarga.",
        memory: "Heap JS usado em bytes e contagem DOM por CDP. Coleta forçada apenas após editar e medir.",
        scope: "Chrome do runner, primeiro acesso em novo contexto e recarga no mesmo contexto. Sem simulação de CPU ou RAM de dispositivo físico.",
      },
      cold, warm, errors, rows,
    };
    writeFileSync(path + ".json", JSON.stringify(report, null, 2) + "\n");
    if (rows.length) {
      const keys = Object.keys(rows[0]!) as (keyof Reading)[];
      const lines = [keys.join(","), ...rows.map(row => keys.map(k => row[k]).join(","))];
      writeFileSync(path + ".csv", lines.join("\n") + "\n");
    }
    return { cold, warm };
  }

  for (let run = 1; run <= 30; run++) {
    const mobile = width === 360;
    const context = await browser.newContext({ viewport, offline: true, isMobile: mobile, hasTouch: mobile });
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    page.on("pageerror", e => errors.push("Rodada " + run + " · " + e.message.slice(0, 240)));
    try {
      const cdp = await context.newCDPSession(page);
      await page.addInitScript({ content: observer });
      const cold = await measure(page, cdp, width, run);
      rows.push(cold.row);
      const warm = await measure(page, cdp, width, run, cold.shownId);
      rows.push(warm.row);
      console.log("SM-58 " + width + " px · " + run + "/30 · " + [cold.row, warm.row]
        .map(r => [r.openMs, r.noteMs, r.saveMs].map(Math.round).join("/")).join(" · ") + " ms");
    } catch (error) {
      const message = String(error).split("\n")[0]!.slice(0, 240);
      errors.push("Rodada " + run + " · " + message);
      const state = await page.evaluate(`({
        seeded: typeof window.fixtureMs === "number", selected: localStorage.getItem("solano:atual"),
        ready: document.readyState, title: document.querySelector(".piece")?.textContent,
        first: document.querySelector('[data-staff="part-0"] svg')?.getBoundingClientRect().toJSON(),
        glyphs: document.querySelectorAll('[data-staff="part-0"] .vf-notehead').length,
        probe: window.qa,
      })`).catch(() => null);
      console.error(message, JSON.stringify(state));
      await page.screenshot({ path: path + "-erro.png", timeout: 5000 }).catch(() => {});
    } finally {
      await context.close();
      save();
    }
    // Não insistir em uma medição estruturalmente inválida nem substituir uma tentativa por outra.
    if (errors.length) break;
  }
  const summary = save();
  console.log("SM-58 " + width + " px " + JSON.stringify(summary));
  if (errors.length || summary.cold.valid !== 30 || summary.warm.valid !== 30) process.exitCode = 1;
}

const widths = process.argv[2] ? [Number(process.argv[2])] : [1440, 360];
assert.ok(widths.every(width => width === 1440 || width === 360), "Escolha 1440 ou 360.");
mkdirSync("build/qa", { recursive: true });
const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" },
);
try {
  for (const width of widths) await audit(browser, width);
} finally {
  await browser.close();
}
