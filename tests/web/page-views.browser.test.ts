import { expect, test } from "vitest";
import { applyOverride } from "../../src/layout/part";
import { createScore } from "../../src/web/music";
import { button, current, dialog, scene } from "./accessible";
import { openStored } from "./stored-project";

test("SM-58 · imprimir a revisão móvel e voltar à grade completa", () => scene(async page => {
  const score = createScore("Estudo em dueto", ["flute", "clarinet"], 12);
  const flute = score.score.parts[0]!;
  const clarinet = score.score.parts[1]!;
  applyOverride(score, undefined, { studyParts: [flute.id] });
  await openStored(page, score);
  const sheets = page.locator(".workspace .paper");
  const first = sheets.first().locator(".system").first();
  const clarinetLine = first.locator('[data-staff="' + clarinet.id + '"]');
  await clarinetLine.locator("svg").waitFor();
  expect(await sheets.count()).toBe(2);
  await page.keyboard.press("c");
  await dialog(page, "Inserir nota").waitFor();
  await page.keyboard.press("Enter");
  await first.locator(".vf-notehead").first().waitFor();
  const edited = await current(page);
  expect(edited.score.revision).toBe(score.score.revision + 1);
  const event = edited.score.parts[0]!.measures[0]!.voices[0]!.events[0]!;
  expect(event.kind).toBe("note");
  const note = first.locator('[data-event-id="' + event.id + '"]');
  await note.waitFor();

  await button(page, "Página").first().tap();
  const settings = dialog(page, "Página e exercícios");
  await settings.getByText("Folha A4 · 1 página", { exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await settings.waitFor({ state: "hidden" });
  expect(await sheets.count()).toBe(2);
  expect(await clarinetLine.count()).toBe(1);

  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  expect(await sheets.count()).toBe(1);
  expect(await first.locator("[data-measure-id]").count()).toBe(4);
  expect(await clarinetLine.count()).toBe(0);
  await note.waitFor();
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await clarinetLine.locator("svg").waitFor();
  expect(await sheets.count()).toBe(2);
  await note.waitFor();
  expect(await current(page)).toEqual(edited);
}, true), 30000);
