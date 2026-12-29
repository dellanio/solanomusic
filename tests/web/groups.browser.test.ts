import { expect, test } from "vitest";
import { mkdir } from "node:fs/promises";
import { button, check, current, dialog, duet, scene } from "./accessible";

test("SM-17 criar uma quintina 5:4, preencher a pausa e desfazer em duas revisões", () => scene(async page => {
  await page.setViewportSize({width:1440,height:960});
  await duet(page);
  const before = await current(page);
  const action = page.locator('[data-command="action-tuplet"]').first();
  expect(await action.count()).toBe(1);
  await action.click();
  const form = dialog(page, "Quiáltera personalizada");
  await form.getByLabel("Figuras", {exact:true}).fill("5");
  await form.getByLabel("No tempo de", {exact:true}).fill("4");
  await form.getByRole("combobox", {name:"Unidade",exact:true}).selectOption("16");
  expect(await form.innerText()).toContain("1/20");
  await check(page, "quintina");
  await mkdir("build/qa",{recursive:true});
  await page.screenshot({path:"build/qa/quintina-1440.png"});
  await button(page,"Confirmar").click();
  const grouped = await current(page);
  const first = grouped.score.parts[0]!.measures[0]!.voices[0]!.events;
  expect(first.slice(0,5).every(e=>e.kind==="rest" && e.ratio?.actual===5)).toBe(true);
  await page.keyboard.press("d");
  await dialog(page,"Inserir nota").waitFor();
  await page.keyboard.press("Enter");
  const filled = await current(page);
  expect(filled.score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({
    kind:"note", midi:62, duration:[1,20], ratio:{actual:5,normal:4,unit:16},
  });
  await page.locator(".staff svg").first().waitFor();
  await page.screenshot({path:"build/qa/quintina-pauta.png"});
  await button(page,"Desfazer").click();
  expect(await current(page)).toEqual(grouped);
  await button(page,"Desfazer").click();
  expect(await current(page)).toEqual(before);
}),35000);
