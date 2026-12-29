import { mkdir } from "node:fs/promises";
import { expect, test } from "vitest";
import { createScore } from "../../src/web/music";
import { current, scene, tab } from "./accessible";
import { openStored } from "./stored-project";

for (const width of [1440, 360]) {
  test("SM-58 · fechar a prévia fora da árvore e continuar pelo teclado em " + width + " px", () => scene(async page => {
    await page.setViewportSize({ width, height: width === 360 ? 800 : 960 });
    const initial = createScore("Entrada pelo teclado", "flute", 4);
    await openStored(page, initial);
    const staff = page.locator(".staff").first();
    await tab(page, staff);
    // Verificar a ordem do fechamento sem impor um limite de tempo ao executor.
    await page.evaluate(() => {
      const close = HTMLDialogElement.prototype.close;
      HTMLDialogElement.prototype.close = function (value?: string) {
        if (this.querySelector(".pitch-preview")) {
          const data = document.documentElement.dataset;
          data.closures = (data.closures ?? "") + (this.isConnected ? "visível " : "fora ");
        }
        close.call(this, value);
      };
    });
    for (const key of ["Escape", "Enter"]) {
      await page.keyboard.press("g");
      await page.locator(".pitch-preview").waitFor({ state: "visible" });
      await page.keyboard.press(key);
      await page.locator("dialog[open]").waitFor({ state: "detached" });
      await expect.poll(() => staff.evaluate(el => document.activeElement === el)).toBe(true);
      if (key === "Escape") expect(await current(page)).toEqual(initial);
    }
    const after = await current(page);
    expect(after.score.revision).toBe(initial.score.revision + 1);
    expect(after.score.parts[0]!.measures[0]!.voices[0]!.events[0]!.kind).toBe("note");
    await mkdir("build/qa", { recursive: true });
    await page.screenshot({ path: "build/qa/previa-confirmada-" + width + ".png", animations: "disabled" });
    await page.keyboard.press("Control+z");
    expect(await current(page)).toEqual(initial);
    await page.keyboard.press("Control+Shift+z");
    expect(await current(page)).toEqual(after);
    expect(await page.evaluate(() => document.documentElement.dataset.closures)).toBe("fora fora ");
  }, width === 360), 42000);
}
