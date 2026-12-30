import { once } from "node:events";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { firefox, webkit, type Page } from "playwright-core";
import { afterAll, beforeAll, expect, test } from "vitest";
import { parseProject, type Project } from "../../src/core/archive";

let server: Server;
let origin: string;
beforeAll(async () => {
  const html = await readFile("dist/index.html");
  server = createServer((request, response) => {
    if (request.url !== "/") return response.writeHead(404).end();
    response.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": "connect-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'none'",
    }).end(html);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  origin = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
});
afterAll(async () => {
  if (!server?.listening) return;
  const closed = once(server, "close");
  server.close();
  server.closeAllConnections();
  await closed;
});

async function current(page: Page) {
  return parseProject(await page.evaluate(() =>
    JSON.parse(localStorage.getItem("solano:obra:" + localStorage.getItem("solano:atual"))!).project));
}

function notes(project: Project) {
  return project.score.parts.flatMap(part => part.measures.flatMap(bar =>
    bar.voices.flatMap(voice => voice.events.flatMap(note =>
      note.kind === "note" ? [note.midi, ...(note.extra ?? [])] : []))));
}

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true }).first();
async function save(page: Page, action: string | RegExp) {
  await button(page, "Exportar").click();
  const [file] = await Promise.all([page.waitForEvent("download"), button(page, action).click()]);
  return { name: file.suggestedFilename(), mimeType: "application/octet-stream", buffer: await readFile(await file.path()) };
}

async function open(page: Page, file: Awaited<ReturnType<typeof save>>) {
  await button(page, "Abrir biblioteca").click();
  await page.getByRole("dialog", { name: "Minhas partituras" }).waitFor();
  await page.locator("input[type=file]").setInputFiles(file);
}

// Uma saída adicional para o analisador observa o sinal após o ganho. Mantém
// o relógio, o oscilador, o envelope e o destino de áudio reais do navegador.
function observeAudio() {
  const create = AudioContext.prototype.createGain;
  AudioContext.prototype.createGain = function (this: AudioContext) {
    const gain = create.call(this);
    const meter = this.createAnalyser();
    gain.connect(meter);
    const frame = new Float32Array(meter.fftSize);
    const metrics = document.documentElement.dataset;
    metrics.rate = String(this.sampleRate);
    const timer = window.setInterval(() => {
      if (this.state === "closed") {
        metrics.closed = "yes";
        clearInterval(timer);
        return;
      }
      metrics.state = this.state;
      metrics.elapsed = String(this.currentTime);
      if (this.state !== "running") return;
      meter.getFloatTimeDomainData(frame);
      let peak = 0;
      for (const sample of frame) peak = Math.max(peak, Math.abs(sample));
      if (peak > Number(metrics.peak ?? 0)) metrics.peak = String(peak);
    }, 25);
    return gain;
  };
}

for (const engine of [firefox, webkit]) {
  test("SM-57 " + engine.name() + " · dueto, áudio, intercâmbio e reabertura no dispositivo", async () => {
    const browser = await engine.launch();
    try {
      const page = await browser.newPage({
        viewport: { width: 1440, height: 960 }, locale: "pt-BR", serviceWorkers: "block",
      });
      page.setDefaultTimeout(10000);
      const errors: string[] = [];
      let external = 0;
      page.on("pageerror", error => errors.push(error.message));
      await page.route(/^https?:\/\//, route => {
        if (new URL(route.request().url()).origin === origin) return route.continue();
        external++;
        return route.abort();
      });
      await page.addInitScript(observeAudio);
      await page.goto(origin);
      await page.locator(".staff svg").first().waitFor();
      await button(page, "Nova partitura").click();
      await page.getByRole("textbox", { name: "Título" }).fill("Dueto local");
      await page.getByRole("combobox", { name: "Instrumento" }).selectOption("duet");
      await button(page, "Criar partitura").click();
      await page.getByRole("button", { name: /Selecionar Clarinete/ }).first().click();
      await page.keyboard.press("d");
      await page.getByRole("dialog", { name: "Inserir nota" }).getByText("Ré4", { exact: true }).waitFor();
      await page.keyboard.press("Enter");
      await page.locator("dialog").waitFor({ state: "hidden" });
      const original = await current(page);
      expect(original.score.parts).toHaveLength(2);
      expect(notes(original)).toEqual([60]);
      expect(await page.getByRole("status").allTextContents()).toEqual(
        expect.arrayContaining([expect.stringMatching(/Clarinete.*Ré4.*Dó4/)]));
      await page.getByRole("group", { name: "Grade e partes" }).getByRole("button", { name: "Escrita" }).click();
      await button(page, "Som real").waitFor();

      await button(page, "Reproduzir").click();
      // Se o dispositivo estiver indisponível, ainda exercitar as cópias
      // e registrar o estado do contexto. Ausência de sinal reprova o teste.
      const started = await page.evaluate(() => performance.now());
      await page.waitForFunction(start => {
        const metrics = document.documentElement.dataset;
        return Number(metrics.peak) > 0.001 || metrics.closed === "yes" || performance.now() - start >= 4000;
      }, started);
      const audio = await page.evaluate(() => {
        const { rate, peak, elapsed, state } = document.documentElement.dataset;
        return { sampleRate: Number(rate ?? 0), peak: Number(peak ?? 0), clock: Number(elapsed ?? 0), state };
      });
      console.info("SM_AUDIO", engine.name(), JSON.stringify(audio));
      expect.soft(audio.state).toBe("running");
      expect.soft(audio.clock).toBeGreaterThan(0);
      expect.soft(audio.peak).toBeGreaterThan(0.001);
      expect.soft(audio.peak).toBeLessThanOrEqual(1);
      const stop = button(page, "Parar");
      const playing = await stop.isVisible();
      expect.soft(playing).toBe(true);
      if (playing) await stop.click();
      if (audio.sampleRate) await page.waitForFunction(() => document.documentElement.dataset.closed === "yes");

      const project = await save(page, /^Baixar \.solano,/);
      const midi = await save(page, /^Baixar MIDI,/);
      expect(project.name).toMatch(/\.solano$/i);
      expect(midi.buffer.subarray(0, 4).toString()).toBe("MThd");
      await open(page, midi);
      await page.getByRole("region", { name: "Prévia da importação" }).waitFor();
      expect((await current(page)).score.id).toBe(original.score.id);
      await button(page, "Abrir cópia").click();
      await page.locator("dialog").waitFor({ state: "hidden" });
      const imported = await current(page);
      expect(imported.score.id).not.toBe(original.score.id);
      expect(notes(imported)).toEqual([60]);

      await open(page, project);
      await page.locator("dialog").waitFor({ state: "hidden" });
      const restored = await current(page);
      expect(restored.score.id).not.toBe(original.score.id);
      expect(restored.score).toEqual({ ...original.score, id: restored.score.id });
      await page.reload();
      await page.locator(".system").first().locator(".staff svg").nth(1).waitFor();
      expect(await current(page)).toEqual(restored);
      expect(external).toBe(0);
      expect(errors).toEqual([]);
      const result = {
        engine: engine.name(), version: browser.version(), revision: process.env.SM57_REVISAO ?? process.env.GITHUB_SHA,
        audio, midiBytes: midi.buffer.length, nativeBytes: project.buffer.length, external,
      };
      console.info("SM_NAVEGADOR", JSON.stringify(result));
      await mkdir("build/qa", { recursive: true });
      await writeFile("build/qa/navegador-" + engine.name() + ".json", JSON.stringify(result, null, 2));
    } finally {
      await browser.close();
    }
  }, 60000);
}
