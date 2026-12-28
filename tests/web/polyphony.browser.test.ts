import { mkdir } from "node:fs/promises";
import type { Page } from "playwright-core";
import { expect, test } from "vitest";
import { createScore, writeAt } from "../../src/web/music";
import { button, check, current, dialog, scene } from "./accessible";
import { openStored, reloadStored } from "./stored-project";

const title = "Filtrar e fundir vozes";

async function open(page: Page, overlap = false) {
  const p = createScore("Polifonia da turma", "flute", 1);
  const voices = p.score.parts[0]!.measures[0]!.voices;
  voices[1]!.name = "Resposta";
  writeAt(voices[0]!, [0, 1], overlap ? [1, 2] : [1, 4], 60);
  writeAt(voices[1]!, [0, 1], [1, 4], 64);
  writeAt(voices[1]!, [1, 2], [1, 4], 66);
  writeAt(voices[2]!, [1, 4], [1, 4], 67);
  writeAt(voices[3]!, [3, 4], [1, 4], 68);
  await openStored(page, p);
  await page.locator(".staff svg").first().waitFor();
  expect(await current(page)).toEqual(p);
  if (!(await button(page, title).count())) {
    await button(page, "Página").click();
    await dialog(page, "Página e exercícios").waitFor();
  }
  expect(await button(page, title).count(), "É preciso oferecer a seleção por voz e a fusão na página").toBe(1);
  await button(page, title).click();
  const panel = dialog(page, title);
  await panel.waitFor();
  const voice = (n: number) => panel.getByRole("checkbox", { name: new RegExp("^Voz " + n + "( |$)") });
  await voice(1).uncheck();
  await voice(2).check();
  const preview = panel.getByRole("region", { name: "Prévia das vozes" });
  const review = async () => {
    await button(page, "Ver prévia").click();
    await preview.waitFor();
    expect(await preview.evaluate(node => node === document.activeElement)).toBe(true);
  };
  const combine = async () => {
    await panel.getByLabel("Operação", { exact: true }).selectOption("merge");
    await panel.getByLabel("Voz de destino", { exact: true }).selectOption("1");
    await review();
  };
  return { p, panel, voice, preview, review, combine };
}

async function revision(page: Page, id: string, value: number) {
  await page.waitForFunction(({id,value}) => {
    const raw = localStorage.getItem("solano:obra:" + id);
    return raw && localStorage.getItem("solano:atual") === id && JSON.parse(raw).project.score.revision === value;
  }, { id, value });
  return current(page);
}

test("SM-17 · filtrar vozes 2 e 4 não cria revisão e o próximo comando alcança apenas as três notas", () => scene(async page => {
  const { p, panel, voice, preview, review } = await open(page);
  await voice(4).check();
  await panel.getByLabel("Tipo de evento", { exact: true }).selectOption("notes");
  await review();
  expect(await preview.innerText()).toContain("3 notas");
  expect(await preview.innerText()).toContain("Resposta");
  await button(page, "Selecionar eventos").click();
  await panel.waitFor({ state: "hidden" });
  expect(await current(page)).toEqual(p);
  await page.keyboard.press("ArrowUp");
  const changed = await revision(page, p.score.id, 1);
  const wanted = structuredClone(p);
  wanted.score.revision++;
  for (const index of [1, 3]) {
    for (const e of wanted.score.parts[0]!.measures[0]!.voices[index]!.events) if (e.kind === "note") e.midi++;
  }
  expect(changed).toEqual(wanted);
  await page.keyboard.press("Control+z");
  expect(await revision(page, p.score.id, 0)).toEqual(p);
}), 30000);

test("SM-17 · mudar o intervalo invalida o consentimento e uma única fusão se desfaz, refaz e reabre", () => scene(async page => {
  const { p, panel, preview, review, combine } = await open(page);
  await combine();
  const apply = button(page, "Fundir vozes");
  const consent = panel.getByRole("checkbox", { name: /Confirmo a fusão/ });
  expect(await preview.innerText()).toMatch(/1 acorde/);
  expect(await apply.isDisabled()).toBe(true);
  await consent.check();
  const end = panel.getByLabel("Fim no compasso", { exact: true });
  await end.fill("3/4");
  expect(await apply.count()).toBe(0);
  expect(await current(page)).toEqual(p);
  await review();
  expect(await consent.isChecked()).toBe(false);
  await consent.check();
  await apply.click();
  await panel.waitFor({ state: "hidden" });
  const merged = await revision(page, p.score.id, 1);
  const lines = merged.score.parts[0]!.measures[0]!.voices;
  const before = p.score.parts[0]!.measures[0]!.voices;
  expect(lines[0]!.events.filter(e => e.kind === "note")).toEqual([
    { ...before[0]!.events[0], extra: [64] }, before[1]!.events[2],
  ]);
  expect(lines[1]!.events.every(e => e.kind === "rest")).toBe(true);
  expect(lines.slice(2)).toEqual(before.slice(2));
  await page.keyboard.press("Control+z");
  expect(await revision(page, p.score.id, 0)).toEqual(p);
  await page.keyboard.press("Control+y");
  expect(await revision(page, p.score.id, 1)).toEqual(merged);
  await reloadStored(page, p.score.id);
  await page.locator(".staff svg").first().waitFor();
  expect(await current(page)).toEqual(merged);
}), 35000);

test("SM-17 · a prévia de 360 px identifica o conflito e bloqueia a fusão sem alterar a obra", () => scene(async page => {
  const { p, panel, preview, combine } = await open(page, true);
  await combine();
  const report = await preview.innerText();
  expect(report).toMatch(/compasso 1/i);
  expect(report).toMatch(/voz 2/i);
  expect(report).toMatch(/duraç|sobrepos|ritmo/i);
  expect(await button(page, "Fundir vozes").count()).toBe(0);
  expect(await panel.evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
  await check(page, "polifonia");
  await mkdir("build/qa", { recursive: true });
  await page.screenshot({ path: "build/qa/polifonia-360.png", scale: "css" });
  await button(page, "Cancelar").click();
  await panel.waitFor({ state: "hidden" });
  expect(await current(page)).toEqual(p);
}, true), 35000);
