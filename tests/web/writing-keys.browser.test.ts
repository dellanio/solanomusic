import type { Page } from "playwright-core";
import { expect, test } from "vitest";
import { createScore, writeAt } from "../../src/web/music";
import { current, dialog, scene } from "./accessible";
import { openStored } from "./stored-project";

async function setup(page: Page, withNote = false) {
  const p = createScore("Escrita por letras", "flute", 1);
  if (withNote) writeAt(p.score.parts[0]!.measures[0]!.voices[0]!, [0,1], [1,4], 60);
  await openStored(page, p);
  const staff = page.locator(".staff").first();
  await staff.locator("svg").first().waitFor();
  expect(await current(page)).toEqual(p);
  return { p, staff };
}

test("SM-10 · Esc permite selecionar uma pausa sem preenchê-la, N volta a escrever", () => scene(async page => {
  const { p, staff } = await setup(page);
  await staff.focus();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Enter");
  expect(await current(page)).toEqual(p);
  await page.keyboard.press("n");
  await page.keyboard.press("Enter");
  const written = await current(page);
  expect(written.score.revision).toBe(1);
  expect(written.score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({kind:"note", duration:[1,4]});
  await page.keyboard.press("Control+z");
  expect(await current(page)).toEqual(p);
}), 30000);

test("SM-10 · escolher a figura, o ponto e a pausa pelo teclado mantém a seleção e a revisão", () => scene(async page => {
  await page.setViewportSize({width:1440,height:930});
  const { p, staff } = await setup(page, true);
  const active = (key: string) => page.locator('[data-command="' + key + '"]').first().getAttribute("aria-pressed");
  await staff.locator("[data-event-id]").first().click();
  await page.keyboard.press("n");
  for (const key of ["1","2","3","4","5","6","7"]) {
    await page.keyboard.press(key);
    expect(await active("duration-" + 2 ** (Number(key)-1))).toBe("true");
  }
  await page.keyboard.press("r");
  expect(await active("mode-rest")).toBe("true");
  await page.keyboard.press(".");
  expect(await active("dots-1")).toBe("true");
  await page.keyboard.press(".");
  await page.keyboard.press("r");
  expect(await active("mode-note")).toBe("true");
  expect(await active("dots-1")).toBe("false");
  expect(await current(page)).toEqual(p);
}), 30000);

test("SM-10 · a letra abre a prévia legada, Shift com a letra forma o acorde em um passo reversível", () => scene(async page => {
  const { p } = await setup(page, true);
  await page.keyboard.press("e");
  const prompt = dialog(page,"Inserir nota");
  await prompt.getByText("Mi4",{exact:true}).waitFor();
  await page.keyboard.press("ArrowUp");
  await prompt.getByText("Mi5",{exact:true}).waitFor();
  await page.keyboard.press("Escape");
  await prompt.waitFor({state:"hidden"});
  expect(await current(page)).toEqual(p);
  await page.keyboard.press("Shift+e");
  expect(await prompt.isVisible()).toBe(false);
  const wanted = structuredClone(p);
  wanted.score.revision++;
  Object.assign(wanted.score.parts[0]!.measures[0]!.voices[0]!.events[0]!,{ extra:[64] });
  expect(await current(page)).toEqual(wanted);
  await page.keyboard.press("Shift+e");
  expect(await current(page)).toEqual(wanted);
  await page.keyboard.press("Control+z");
  expect(await current(page)).toEqual(p);
  await page.keyboard.press("Control+y");
  expect(await current(page)).toEqual(wanted);
}), 30000);
