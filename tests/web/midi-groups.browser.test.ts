import { readFile } from "node:fs/promises";
import { unzipSync } from "fflate";
import type { Page } from "playwright-core";
import { expect, test } from "vitest";
import { midiBytes } from "../../src/core/play/midi";
import { concert } from "../workers/export/midi-fixture";
import { button, check, current, dialog, scene } from "./accessible";
import { openStored } from "./stored-project";

async function prepare(page: Page) {
  const p = concert();
  p.score.revision = 18;
  await openStored(page, p);
  await page.locator(".staff svg").first().waitFor();
  await button(page, "Exportar").first().click();
  const panel = dialog(page, "Exportar");
  const recording = panel.locator('section[aria-label="Gravação"]');
  const consent = recording.getByRole("checkbox", { name:/Separar.*MIDI.*ZIP/i });
  const zip = button(page, "Baixar MIDI em ZIP");
  expect(await recording.innerText()).toMatch(/16 vozes.*15 canais.*2 arquivos.*canal 10/i);
  expect(await zip.isDisabled()).toBe(true);
  expect(await consent.isChecked()).toBe(false);
  return { p, panel, recording, consent, zip };
}

test("SM-53 · em 360 px a oferta exige escolha e baixa a mesma revisão em dois MIDI", () => scene(async page => {
  const { p, panel, consent, zip } = await prepare(page);
  expect(await button(page, "Baixar MIDI").count()).toBe(0);
  await button(page, "Google Drive").click();
  expect(await button(page, "Salvar MIDI em ZIP no Drive").isDisabled()).toBe(true);
  await button(page, "Baixar").click();
  await consent.check();
  expect(await zip.isEnabled()).toBe(true);
  expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await check(page, "midi-em-zip");
  const [download] = await Promise.all([page.waitForEvent("download"), zip.tap()]);
  expect(download.suggestedFilename()).toBe("Teste vozes · grade · r18.zip");
  const bytes = new Uint8Array(await readFile(await download.path()));
  const ids = p.score.parts.map(part => part.id);
  const entries = unzipSync(bytes);
  expect(Object.keys(entries)).toEqual(["01 de 02 - r18.mid","02 de 02 - r18.mid"]);
  expect(Object.values(entries)).toEqual([ids.slice(0,3),ids.slice(3)].map(parts=>midiBytes(p, {parts})));
  await button(page, "Exportar").first().click();
  expect(await consent.isChecked()).toBe(false);
  const [copy] = await Promise.all([page.waitForEvent("download"), button(page, "Baixar a mesma revisão").click()]);
  expect(new Uint8Array(await readFile(await copy.path()))).toEqual(bytes);
  expect(await current(page)).toEqual(p);
}, true), 35000);

test("SM-53 · trocar de parte, percurso ou trecho revoga o ZIP e quinze canais usam MIDI comum", () => scene(async page => {
  await page.setViewportSize({ width:1440, height:940 });
  const { p, panel, recording, consent, zip } = await prepare(page);
  await consent.check();
  const select = panel.getByLabel("Escopo da exportação");
  await select.selectOption(p.score.parts[3]!.id);
  expect(await consent.count()).toBe(0);
  expect(await button(page, "Baixar MIDI").isEnabled()).toBe(true);
  await select.selectOption("");
  expect(await zip.isDisabled()).toBe(true);
  await consent.check();
  await recording.locator("summary").filter({hasText:/Obra inteira/}).click();
  await recording.getByLabel("Ignorar repetições e saltos").check();
  expect(await consent.isChecked()).toBe(false);
  await consent.check();
  await recording.getByLabel("Escolher trecho").check();
  expect(await consent.isChecked()).toBe(false);
  await consent.check();
  const last = recording.getByLabel("Até o compasso");
  await last.fill("2");
  expect(await consent.isChecked()).toBe(false);
  await last.fill("1");
  expect(await consent.count()).toBe(0);
  const [download] = await Promise.all([page.waitForEvent("download"), button(page, "Baixar MIDI").click()]);
  expect(download.suggestedFilename()).toBe("Teste vozes · grade · r18.mid");
  expect(new Uint8Array(await readFile(await download.path()))).toEqual(midiBytes(p, { linear:true, endMeasure:0 }));
  expect(await current(page)).toEqual(p);
}), 35000);
