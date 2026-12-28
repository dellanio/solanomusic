import { mkdir, readFile } from "node:fs/promises";
import { strToU8 } from "fflate";
import type { Page } from "playwright-core";
import { expect, test } from "vitest";
import { button, check, current, scene, tab } from "./accessible";
import { hands } from "../workers/import/review-midi";
import { drumMap } from "../workers/import/review-drums";
import { attributes, bundle, measure, ornament, rest, score } from "../workers/xml/samples";

const saved = (page: Page) => page.evaluate(() => Object.entries(localStorage)
  .filter(([key]) => key.startsWith("solano:obra:") || key === "solano:atual").sort());

async function choose(page: Page, name: string, bytes: Uint8Array) {
  const external: string[] = [];
  page.on("request", req => { if (/^https?:/.test(req.url())) external.push(req.url()); });
  await page.locator("input[type=file]").setInputFiles({
    name, mimeType: "application/octet-stream", buffer: Buffer.from(bytes),
  });
  await page.locator('dialog [role=alert], dialog [aria-label="Prévia da importação"]').first().waitFor();
  return external;
}

async function report(page: Page) {
  const [file] = await Promise.all([page.waitForEvent("download"), button(page, "Baixar relatório").click()]);
  expect(file.suggestedFilename()).toMatch(/\.relatorio\.json$/);
  return JSON.parse(await readFile(await file.path(), "utf8"));
}

async function capture(page: Page, name: string) {
  await mkdir("build/qa", { recursive: true });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  expect(await page.locator(".import-scroll").evaluate(e => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
  await page.screenshot({ path: "build/qa/" + name + ".png", animations: "disabled", scale: "css" });
}

test("SM-48 · comparar grades, dividir mãos e revisar ataque deslocado a 360 px", () => scene(async page => {
  const before = await saved(page);
  const external = await choose(page, "ensaio.mid", hands(1));
  const table = page.getByRole("table", { name: "Comparação das grades MIDI" });
  await table.waitFor();
  const cell = (value: string) => table.getByRole("row").filter({ hasText: value }).getByRole("cell").allTextContents();
  // Só o início muda na grade ternária. O fim fica no pulso 416.
  expect(await cell("1/8")).toEqual(["6", "129"]);
  expect(await cell("1/12")).toEqual(["1", "1"]);
  expect(await cell("1/16")).toEqual(["6", "57"]);
  expect(await cell("1/24")).toEqual(["1", "1"]);
  expect(await cell("1/32")).toEqual(["6", "29"]);
  await table.evaluate(el => el.scrollIntoView({ block: "center" }));
  await capture(page, "importacao-grades-360");

  const channel = page.getByLabel("Divisão de mãos", { exact: true });
  await tab(page, channel);
  await channel.selectOption("60");
  await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Divisão de mãos");
  const grid = page.getByLabel("Quantização MIDI", { exact: true });
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("ArrowUp");
  await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Quantização MIDI");
  expect(await grid.inputValue()).toBe("12");
  expect(await channel.inputValue()).toBe("60");
  const staff = page.getByLabel("Pauta da prévia");
  expect(await staff.locator("option").count()).toBe(3);
  await staff.selectOption("1");
  expect(await page.locator('figure [role="img"]').getAttribute("aria-label")).toContain("Dó3");
  await channel.evaluate(el => el.parentElement!.scrollIntoView({ block: "start" }));
  await capture(page, "importacao-maos-360");
  await page.getByText("Comparar contagens", { exact: true }).click();
  await button(page, "Próxima diferença · parte 1, compasso 1").click();
  const counts = page.getByRole("row").filter({ hasText: "Ataques MIDI" }).getByRole("cell");
  expect(await counts.allTextContents()).toEqual(["5", "4"]);
  await button(page, "Próxima diferença · parte 1, compasso 2").click();
  expect(await counts.allTextContents()).toEqual(["0", "1"]);
  await check(page, "importacao-divergencias");
  await page.locator(".import-checks").evaluate(el => el.scrollIntoView({ block: "start" }));
  await capture(page, "importacao-divergencias-360");
  await button(page, "Revisar compasso 2 da parte 1").click();
  expect(await staff.inputValue()).toBe("0");
  await page.getByText("Compasso 2 de 2", { exact: true }).waitFor();
  await page.locator(".import-sample").evaluate(el => el.scrollIntoView({ block: "start" }));
  await capture(page, "importacao-audicao-360");
  const data = await report(page);
  expect(data).toMatchObject({ grid: 12, splitAt: 60, attacks: { source: 7, result: 7 } });
  expect(data.parts[0].issues[0]).toMatchObject({ sourceMeasure: 1, measure: 2, source: "383", result: "384" });
  expect(await saved(page)).toEqual(before);
  await button(page, "Abrir cópia").click();
  await page.locator("dialog").waitFor({ state: "hidden" });
  const project = await current(page);
  expect(project.score.parts[0]!.staves![0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({ midi: 48 });
  expect(external).toEqual([]);
}, true), 35000);

test("SM-46/47 · conferir cada compasso, ouvir o trecho e encerrar o áudio ao navegar ou cancelar", () => scene(async page => {
  await page.setViewportSize({ width: 1366, height: 1080 });
  const before = await saved(page);
  const external = await choose(page, "ritmo.mxl", bundle(ornament));
  await page.getByText("Comparar contagens", { exact: true }).click();
  await page.getByLabel("Parte da comparação").selectOption("1");
  const bar = page.getByLabel("Compasso da comparação");
  await bar.selectOption("2");
  const row = page.getByRole("row").filter({ has: page.getByText("Notas", { exact: true }) });
  expect(await row.getByRole("cell").allTextContents()).toEqual(["1", "1"]);
  await page.locator(".import-comparison").evaluate(el => el.scrollIntoView({ block: "start" }));
  await capture(page, "importacao-comparacao-desktop");
  await button(page, "Mostrar compasso 2 na prévia").click();
  await page.getByText("Compasso 2 de 2", { exact: true }).waitFor();
  // Instrumentar somente a criação para observar o contexto Web Audio real.
  await page.evaluate(() => {
    const create = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function() {
      const node = create.call(this);
      const root = document.documentElement;
      root.dataset.audio = "aberto";
      this.addEventListener("statechange", () => {
        if (this.state === "closed") root.dataset.audio = "fechado";
      });
      return node;
    };
  });
  const start = async () => {
    await button(page, "Ouvir compasso").click();
    await page.waitForFunction(() => document.documentElement.dataset.audio === "aberto");
    await button(page, "Parar prévia").waitFor();
  };
  const closed = () => page.waitForFunction(() => document.documentElement.dataset.audio === "fechado");
  await start();
  await button(page, "Parar prévia").click();
  await closed();
  await start();
  await button(page, "Compasso anterior").click();
  await closed();
  await start();
  await button(page, "Cancelar").click();
  await closed();
  expect(await saved(page)).toEqual(before);
  expect(external).toEqual([]);
}), 35000);

test("SM-46 · baixar o diagnóstico de interrupção sem incluir o arquivo inválido ou criar uma obra", () => scene(async page => {
  const before = await saved(page);
  const bytes = strToU8("<score-partwise><work><work-title>Marcador privado</work-title>");
  const external = await choose(page, "arquivo-local.musicxml", bytes);
  await page.locator("dialog [role=alert]").waitFor();
  expect(await button(page, "Abrir cópia").count()).toBe(0);
  const data = await report(page);
  expect(data).toMatchObject({ status: "interrupted", code: 422, bytes: bytes.length, message: expect.any(String) });
  expect(JSON.stringify(data)).not.toMatch(/Marcador privado|arquivo-local/);
  await capture(page, "importacao-interrompida-360");
  await button(page, "Cancelar").click();
  expect(await saved(page)).toEqual(before);
  expect(external).toEqual([]);
}, true), 25000);

test("SM-47 · abrir uma prévia encerra o áudio da partitura em edição", () => scene(async page => {
  await button(page, "Reproduzir").click();
  await button(page, "Pausar").waitFor();
  await choose(page, "outro-trecho.mxl", bundle(ornament));
  expect(await page.locator('button[aria-label="Reproduzir"]').count()).toBe(1);
  await button(page, "Cancelar").click();
  await button(page, "Reproduzir").waitFor();
}), 20000);

test("SM-47 · abrir o mapa na pauta e barra do conflito com o som preservado", () => scene(async page => {
  const before = await saved(page);
  const external = await choose(page, "mapa.mxl", bundle(drumMap()));
  await page.getByText("Comparar contagens", { exact: true }).click();
  await button(page, "Próxima diferença · parte 1, compasso 2").click();
  await button(page, "Revisar compasso 2 da parte 1").click();
  expect(await page.getByLabel("Pauta da prévia").inputValue()).toBe("1");
  await page.getByText("Mapa de percussão · compasso 2", { exact: true }).click();
  const map = page.getByRole("list", { name: "Destinos dos golpes" });
  expect(await map.getByRole("listitem").count()).toBe(2);
  expect(await map.innerText()).toMatch(/Caixa.*MIDI 38[\s\S]*linha 3/i);
  expect(await map.innerText()).toMatch(/Chimbal.*MIDI 42[\s\S]*sem vínculo/i);
  await page.locator(".import-listen").evaluate(el => el.scrollIntoView({ block: "start" }));
  await check(page, "importacao-mapa");
  await capture(page, "importacao-mapa-360");
  const data = await report(page);
  expect(data.parts[0].measures[1].percussionMap).toMatchObject([
    { midi: 38, linked: true }, { midi: 42, linked: false },
  ]);
  await button(page, "Cancelar").click();
  expect(await saved(page)).toEqual(before);
  expect(external).toEqual([]);
}, true), 30000);

test("SM-47 · o atalho de um aviso isolado mostra a barra mesmo sem perda de contagem", () => scene(async page => {
  const data = score(measure(attributes + rest) + measure(rest.replace("<note>", '<note attack="2">'), 2));
  const external = await choose(page, "aviso.musicxml", data);
  await page.getByText("Comparar contagens", { exact: true }).click();
  await button(page, "Próximo aviso · parte 1, compasso 2").click();
  await page.getByText("Avisos do compasso 2", { exact: true }).waitFor();
  expect(await page.locator(".import-comparison .import-hints").innerText()).toMatch(/ataque/i);
  await button(page, "Mostrar compasso 2 na prévia").click();
  await page.getByText("Compasso 2 de 2", { exact: true }).waitFor();
  await button(page, "Cancelar").click();
  expect(external).toEqual([]);
}, true), 20000);
