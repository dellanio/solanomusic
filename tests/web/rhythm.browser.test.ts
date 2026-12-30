import { mkdir } from "node:fs/promises";
import { expect, test } from "vitest";
import { scene, check, button, dialog, current, duet } from "./accessible";

test("SM-05 alternar escrita e som real é uma preferência de leitura", () => scene(async page => {
  await duet(page);
  const raw = () => page.evaluate(() => localStorage.getItem("solano:obra:" + localStorage.getItem("solano:atual")));
  const before = await raw();
  expect(before).toBeTruthy();
  await page.getByRole("group",{name:"Grade e partes"}).getByRole("button",{name:"Altura escrita",exact:true}).click();
  expect(await button(page,"Som real").getAttribute("aria-pressed")).toBe("true");
  expect(await raw()).toBe(before);
  expect(await button(page,"Desfazer").isDisabled()).toBe(true);
}),35000);

test("SM-41 o teclado define andamento e grupos da grade e a duração tocada de um ataque", () => scene(async page => {
  await duet(page);
  await page.keyboard.press("d");
  await dialog(page, "Inserir nota").waitFor();
  await page.keyboard.press("Enter");
  const original=await current(page);
  await button(page,/^Andamento/).click();
  const form = dialog(page,"Andamento");
  const inBar = form.getByRole("combobox",{name:"Aplicar andamento"});
  expect(await inBar.count()).toBe(1);
  await inBar.selectOption("local");
  await form.getByLabel("Batidas por minuto").fill("87");
  const groups = form.getByLabel(/Grupos de pulsação/);
  await groups.fill("2+3");
  await button(page,"Confirmar").click();
  await form.getByText(/somar 4/i).waitFor();
  expect(await current(page)).toEqual(original);
  await groups.fill("2+2");
  expect(await form.getByRole("alert").count()).toBe(0);
  await form.getByLabel(/Duração tocada/).fill("72");
  await check(page,"andamento");
  await mkdir("build/qa",{recursive:true});
  for (const width of [1440,1024,768,360,720]) {
    await page.setViewportSize({width,height:width===360?800:width===720?540:940});
    await page.evaluate(async()=>{await document.fonts.ready;await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({path:"build/qa/andamento-"+width+".png",scale:"css"});
  }
  await button(page,"Confirmar").click();
  await form.waitFor({state:"hidden"});
  const after=await current(page);
  for (const line of after.score.parts) expect(line.measures[0]).toMatchObject({groups:[2,2],bpm:87});
  expect(after.layouts.bpm).toBe(original.layouts.bpm);
  expect(after.score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({gate:72,duration:[1,4]});
  expect(after.score.parts[1]!.measures[0]!.voices[0]!.events[0]).not.toHaveProperty("gate");
  await button(page,"Desfazer").click();
  expect(await current(page)).toEqual(original);
}),35000);
