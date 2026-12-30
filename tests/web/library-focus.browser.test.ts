import { mkdir } from "node:fs/promises";
import { expect, test } from "vitest";
import { button, dialog, enter, focus, scene, tab } from "./accessible";

for (const width of [360, 1440]) {
  test("SM-57 a biblioteca começa antes de Importar e da busca em " + width + " px", () => scene(async page => {
    await page.setViewportSize({ width, height: width === 360 ? 800 : 960 });
    const trigger = button(page, "Minhas partituras");
    await enter(page, trigger);
    const panel = dialog(page, "Minhas partituras");
    const section = panel.getByRole("button", { name: "Biblioteca", exact: true });
    await section.waitFor();
    await focus(section, "Entrada pelo início da biblioteca");
    expect(await section.getAttribute("aria-pressed")).toBe("true");
    await mkdir("build/qa", { recursive: true });
    const engine = page.context().browser()!.browserType().name();
    const prefix = engine === "chromium" ? "" : engine + "-";
    await page.screenshot({ path: "build/qa/" + prefix + "biblioteca-foco-" + width + ".png", scale: "css" });
    await tab(page, panel.getByRole("button", { name: /Importar MusicXML/ }));
    await tab(page, panel.getByRole("searchbox", { name: "Buscar partituras" }));
    await page.keyboard.press("Escape");
    await panel.waitFor({ state: "hidden" });
    await focus(trigger, "Retorno à obra");
  }), 35000);
}
