import { mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, type Browser, type Page } from "playwright-core";
import { afterAll, beforeAll, expect, test } from "vitest";
import { strFromU8, strToU8 } from "fflate";
import { parseProject } from "../../src/core/archive";
import { bundle, ornament } from "../workers/xml/samples";

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
}, 35000);
afterAll(async () => { await browser?.close(); }, 20000);

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).first();
const xml = strToU8(strFromU8(ornament).replace("<part-list>", "<work><work-title>Estudo local</work-title></work><part-list>"));
const input = (name: string, bytes: Uint8Array) => ({ name, mimeType: "application/octet-stream", buffer: Buffer.from(bytes) });
const selectFile = (page: Page, name: string, bytes: Uint8Array) => page.locator("input[type=file]").setInputFiles(input(name, bytes));
const preview = (page: Page) => page.getByRole("region", { name: "Prévia da importação" });
async function open(page: Page, name: string, bytes: Uint8Array) {
  await button(page, "Abrir biblioteca").click();
  await page.locator("dialog").waitFor();
  await selectFile(page, name, bytes);
  await page.locator('dialog [aria-label="Prévia da importação"], dialog [role="alert"]').first().waitFor();
}
async function saved(page: Page) {
  return page.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith("solano:obra:")).sort());
}
async function current(page: Page) {
  return parseProject(await page.evaluate(() =>
    JSON.parse(localStorage.getItem("solano:obra:" + localStorage.getItem("solano:atual"))!).project));
}
async function screen(page: Page, name: string) {
  await mkdir("build/qa", { recursive: true });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: "build/qa/" + name + ".png", animations: "disabled" });
}
async function offline(run: (page: Page) => Promise<void>) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  const errors: string[] = [];
  const network: string[] = [];
  page.setDefaultTimeout(5000);
  page.on("pageerror", error => errors.push(error.message));
  try {
    await page.goto(pathToFileURL(resolve("dist/index.html")).href);
    await page.locator(".staff svg").first().waitFor();
    await page.context().setOffline(true);
    page.on("request", request => { if (/^https?:/.test(request.url())) network.push(request.url()); });
    await run(page);
    expect(network).toEqual([]);
    expect(errors).toEqual([]);
  } finally {
    await page.close();
  }
}

test("SM-46 e SM-47 revisar antes de abrir, preservar bytes e cancelar sem persistência", () => offline(async page => {
  await button(page, "Nova partitura").click();
  await page.locator("input[name=title]").fill("Obra preservada");
  await button(page, "Criar partitura").click();
  await page.getByText("Obra preservada", { exact: true }).first().waitFor();
  const original = await current(page);
  const before = await saved(page);
  const bytes = bundle(xml);
  let workers = 0;
  page.on("worker", () => { workers++; });
  await open(page, "ensaio.mxl", bytes);
  expect(await preview(page).count()).toBe(1);
  expect(workers).toBeGreaterThan(0);
  expect(await preview(page).innerText()).toMatch(/MusicXML 4\.0/i);
  await preview(page).locator("svg[data-event-id], .staff svg").first().waitFor();
  await screen(page, "importacao-partitura");
  await preview(page).locator("summary").filter({ hasText: "Comparar contagens" }).click();
  const row = preview(page).getByRole("row").filter({ hasText: "Cifras" });
  expect(await row.getByRole("cell").allTextContents()).toEqual(["0", "0"]);
  expect(await saved(page)).toEqual(before);
  const [source] = await Promise.all([page.waitForEvent("download"), button(page, "Baixar original").click()]);
  expect(source.suggestedFilename()).toBe("ensaio.mxl");
  expect(await readFile(await source.path())).toEqual(Buffer.from(bytes));
  const [report] = await Promise.all([page.waitForEvent("download"), button(page, "Baixar relatório").click()]);
  expect(JSON.parse(await readFile(await report.path(), "utf8")).source).toMatchObject({ notes: 4, grace: 1 });
  await button(page, "Cancelar").click();
  expect(await saved(page)).toEqual(before);
  expect((await current(page)).score.id).toBe(original.score.id);
  await open(page, "ensaio.musicxml", xml);
  await button(page, "Abrir cópia").click();
  await page.getByText("Estudo local", { exact: true }).first().waitFor();
  const result = await current(page);
  expect(result.score.id).not.toBe(original.score.id);
  expect((await saved(page))).toEqual(expect.arrayContaining(before));
  expect(result.score.parts[0]!.measures).toHaveLength(2);
}), 35000);

test("SM-48 alterar a grade MIDI antes de criar a cópia, inclusive a 360 px", () => offline(async page => {
  const events = [0, 0x90, 60, 77, 0, 0x99, 38, 77, 32, 0x80, 60, 0, 0, 0x89, 38, 0, 0, 255, 47, 0];
  const midi = Uint8Array.of(77,84,104,100,0,0,0,6,0,0,0,1,0,96,77,84,114,107,0,0,0,events.length,...events);
  const before = await saved(page);
  await open(page, "teste.mid", midi);
  expect(await preview(page).count()).toBe(1);
  expect(await preview(page).innerText()).toMatch(/canais 1, 10/i);
  expect(await preview(page).innerText()).toMatch(/percussão/i);
  await page.setViewportSize({ width: 360, height: 780 });
  const grid = page.getByRole("combobox", { name: "Quantização MIDI" });
  await grid.selectOption("12");
  await page.waitForFunction(() => document.querySelector<HTMLSelectElement>('[aria-label="Quantização MIDI"]')?.value === "12");
  expect(await saved(page)).toEqual(before);
  expect(await page.locator("dialog").evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await screen(page, "importacao-midi-360");
  await button(page, "Abrir cópia").click();
  await page.locator("dialog").waitFor({ state: "hidden" });
  const project = await current(page);
  expect(project.score.parts).toHaveLength(2);
  expect(project.score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({ midi: 60, duration: [1, 12] });
}), 25000);

test("SM-43 a SM-45 interromper legado, XML inválido e excesso sem substituir a obra", () => offline(async page => {
  const before = await saved(page);
  for (const ext of ["enc", "musx"]) {
    await open(page, "legado." + ext, xml);
    const message = await page.locator('dialog [role="alert"]').first().innerText();
    expect(message).toMatch(/MusicXML/);
    expect(message).toMatch(/versão/i);
    expect(await button(page, "Abrir cópia").count()).toBe(0);
    await button(page, "Cancelar").click();
  }
  await open(page, "erro.xml", strToU8('<!DOCTYPE x SYSTEM "https://example.invalid/d"><x/>'));
  expect(await page.locator("dialog").innerText()).toMatch(/422/);
  expect(await button(page, "Baixar original").isVisible()).toBe(true);
  expect(await button(page, "Abrir cópia").count()).toBe(0);
  await button(page, "Cancelar").click();
  await open(page, "grande.mxl", new Uint8Array(8 * 1024 * 1024 + 1));
  expect(await page.locator("dialog").innerText()).toMatch(/413/);
  expect(await saved(page)).toEqual(before);
}), 25000);

test("SM-43 encerrar a leitura pendente ao cancelar ou atingir o tempo limite", () => offline(async page => {
  // Pausar a entrega da mensagem mantém o worker real ativo sem introduzir
  // temporizadores artificiais no código do produto.
  await page.clock.install();
  await page.evaluate(() => { Worker.prototype.postMessage = () => {}; });
  const before = await saved(page);
  for (const cancel of [true, false]) {
    await button(page, "Abrir biblioteca").click();
    await selectFile(page, "pausa.musicxml", xml);
    await page.locator('dialog [role="status"],dialog [role="alert"]').first().waitFor();
    await expect.poll(() => page.workers().length, { timeout: 2000 }).toBe(1);
    const closed = new Promise<void>(done => page.workers()[0]!.once("close", () => done()));
    if (cancel) await button(page, "Cancelar").click();
    else {
      await page.clock.fastForward(30000);
      await page.locator('dialog [role="alert"]').first().waitFor();
      expect(await page.locator("dialog").innerText()).toMatch(/tempo/i);
    }
    await closed;
    expect(await saved(page)).toEqual(before);
  }
}), 25000);

test("SM-47 · comparar por parte leva à pauta e ao compasso com âncora deslocada, inclusive a 360 px", () => offline(async page => {
  await page.setViewportSize({ width: 360, height: 800 });
  const before = await saved(page);
  const pause = "<note><rest/><duration>4</duration></note>";
  const head = "<pitch><step>D</step><octave>4</octave></pitch>";
  const moved = "<note><grace/>" + head + "</note><forward><duration>1</duration></forward>" +
    "<note>" + head + "<duration>3</duration></note>";
  const source = strToU8('<score-partwise version="4.0"><part-list>' +
    ["Flauta", "Voz"].map((name, i) =>
      '<score-part id="P' + i + '"><part-name>' + name + "</part-name></score-part>").join("") +
    "</part-list>" + [pause, moved].map((content, i) =>
      '<part id="P' + i + '"><measure number="1"><attributes><divisions>1</divisions>' +
      "<time><beats>4</beats><beat-type>4</beat-type></time></attributes>" + pause +
      '</measure><measure number="2">' + content + "</measure></part>").join("") + "</score-partwise>");
  await button(page, "Minhas partituras, SolanoMusic").click();
  await page.locator("dialog").waitFor();
  await selectFile(page, "amostra.mxl", bundle(source));
  await preview(page).waitFor();
  const panel = preview(page);
  await panel.getByText("Comparar contagens", { exact: true }).click();
  await panel.getByLabel("Parte da comparação", { exact: true }).selectOption({ label: "2 · Voz" });
  const row = panel.getByRole("row").filter({ hasText: "Ornamentos" });
  expect(await row.getByRole("cell").allTextContents()).toEqual(["1", "1"]);
  await panel.getByText(/Âncoras.*3.*1/).first().waitFor();
  await button(page, "Revisar compasso 2 da parte 2").click();
  expect(await panel.getByLabel("Pauta da prévia").inputValue()).toBe("1");
  await panel.getByText("Compasso 2 de 2", { exact: true }).waitFor();
  const [download] = await Promise.all([page.waitForEvent("download"), button(page, "Baixar relatório").click()]);
  const report = JSON.parse(await readFile(await download.path(), "utf8"));
  expect(report.parts[1].issues[0]).toMatchObject({ kind: "anchors", measure: 2, source: "0/1", result: "1/4" });
  expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await button(page, "Cancelar").click();
  expect(await saved(page)).toEqual(before);
}), 35000);

test("SM-47 · revisar uma ligadura incompleta abre a mão correta e mantém o original", () => offline(async page => {
  const before = await saved(page);
  const pitch = "<pitch><step>C</step><octave>4</octave></pitch>";
  const lower = "<voice>5</voice><staff>2</staff></note>";
  const pause = "<note><rest/><duration>4</duration>";
  const upper = pause + "</note><backup><duration>4</duration></backup>";
  const half = "<note>" + pitch + "<duration>2</duration>";
  const source = strToU8('<score-partwise version="4.0"><part-list><score-part id="P">' +
    '<part-name>Piano</part-name></score-part></part-list><part id="P"><measure number="1">' +
    '<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time>' +
    '<staves>2</staves></attributes>' + upper + pause + lower + '</measure><measure number="2">' +
    upper + half + '<tie type="start"/>' + lower + half + lower + "</measure></part></score-partwise>");
  await open(page, "piano.musicxml", source);
  const panel = preview(page);
  await panel.getByText("Comparar contagens", { exact: true }).click();
  await panel.getByLabel("Parte da comparação", { exact: true }).selectOption("1");
  await panel.getByText("Ligaduras de duração · compasso 2", { exact: true }).waitFor();
  await page.setViewportSize({ width: 360, height: 800 });
  await button(page, "Revisar compasso 2 da parte 1").click();
  expect(await panel.getByLabel("Pauta da prévia").inputValue()).toBe("1");
  await panel.getByText("Compasso 2 de 2", { exact: true }).waitFor();
  expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  const [download] = await Promise.all([page.waitForEvent("download"), button(page, "Baixar relatório").click()]);
  const report = JSON.parse(await readFile(await download.path(), "utf8"));
  expect(report.parts[0].issues[0]).toMatchObject({
    kind: "links", field: "ties", measure: 2, staff: 2, voice: 1, source: "1", result: "0",
  });
  await button(page, "Cancelar").click();
  expect(await saved(page)).toEqual(before);
}), 35000);

test("SM-47 · a prévia identifica a armadura e a cifra escritas além da altura real", () => offline(async page => {
  const source = strToU8('<score-partwise version="4.0"><part-list><score-part id="P">' +
    '<part-name>Clarinete</part-name></score-part></part-list><part id="P"><measure number="1">' +
    '<attributes><divisions>1</divisions><key><fifths>2</fifths><mode>major</mode></key>' +
    '<time><beats>4</beats><beat-type>4</beat-type></time><transpose><chromatic>-2</chromatic></transpose></attributes>' +
    '<harmony><root><root-step>D</root-step></root><kind>major</kind><bass><bass-step>A</bass-step></bass></harmony>' +
    '<note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration></note></measure></part></score-partwise>');
  await open(page, "clarinete.musicxml", source);
  const panel = preview(page);
  const selected = panel.locator('figure [role="img"]').first();
  const label = await selected.getAttribute("aria-label");
  expect(label).toMatch(/armadura.*Ré maior/i);
  expect(label).toMatch(/Ré4.*som real Dó4/i);
  expect(label).toContain("D/A");
  await selected.locator("svg text").filter({ hasText: "D/A" }).first().waitFor({ state: "attached" });
  await button(page, "Cancelar").click();
}), 35000);

test("SM-47 · a prévia da mão de destino mostra os dois ataques, sem duplicar a nota transferida", () => offline(async page => {
  const source = strToU8('<score-partwise version="4.0"><part-list><score-part id="P1">' +
    '<part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1">' +
    '<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time>' +
    '<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef>' +
    '<clef number="2"><sign>F</sign><line>4</line></clef></attributes>' +
    '<note id="SMcross-P1-S1-V1-N1"><pitch><step>C</step><octave>5</octave></pitch>' +
    '<duration>4</duration><voice>1</voice><staff>2</staff></note><backup><duration>4</duration></backup>' +
    '<note><pitch><step>C</step><octave>3</octave></pitch><duration>4</duration><voice>5</voice><staff>2</staff></note>' +
    '</measure></part></score-partwise>');
  await open(page, "piano.mxl", bundle(source));
  const panel = preview(page);
  const selected = panel.locator('figure [role="img"]').first();
  expect(await selected.getAttribute("aria-label")).not.toContain("Dó5");
  await panel.getByLabel("Pauta da prévia").selectOption("1");
  expect(await selected.getAttribute("aria-label")).toMatch(/Dó3.*Dó5/);
  const attacks = selected.locator("svg [data-event-id]");
  await attacks.nth(1).waitFor({ state: "attached" });
  expect(await attacks.count()).toBe(2);
  await button(page, "Cancelar").click();
}), 35000);
