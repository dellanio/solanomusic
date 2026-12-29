import { expect, test } from "vitest";
import { button, current, dialog, scene } from "./accessible";

test("SM-36 · o campo Linhas informa o limite antes da confirmação do instrumento",()=>scene(async page=>{
  await page.keyboard.press("Control+s");
  const before=await current(page);
  await button(page,"Instrumentos").first().click();
  const panel=dialog(page,"Instrumentos");
  await panel.locator('[name="instrument"]').selectOption("custom");
  const lines=panel.locator('[name="lines"]');
  expect(await lines.getAttribute("min")).toBe("1");
  expect(await lines.getAttribute("max")).toBe("5");
  await lines.fill("6");
  expect(await lines.evaluate(el=>(el as HTMLInputElement).validity.rangeOverflow)).toBe(true);
  await lines.fill("5");
  expect(await lines.evaluate(el=>(el as HTMLInputElement).checkValidity())).toBe(true);
  await page.keyboard.press("Escape");
  expect(await current(page)).toEqual(before);
}),30000);
