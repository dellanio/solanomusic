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

for (const width of [320, 360, 768, 1024, 1440]) {
  test("SM-57 a orientação da busca permanece legível e a limpeza devolve o foco em " + width + " px", () => scene(async page => {
    await page.setViewportSize({ width, height: width === 320 ? 480 : 800 });
    await enter(page, button(page, "Minhas partituras"));
    const panel = dialog(page, "Minhas partituras");
    const search = panel.getByRole("searchbox", { name: "Buscar partituras" });
    await tab(page, search);
    const measured = await search.evaluate(async input => {
      await document.fonts.ready;
      const style = getComputedStyle(input);
      const example = getComputedStyle(input, "::placeholder");
      function luminance(color: string) {
        const channels = color.match(/[\d.]+/g)?.map(Number);
        if (channels?.length !== 3) throw new Error("Cor sem fundo sólido " + color);
        return channels.reduce((sum, byte, index) => {
          const c = byte / 255;
          const light = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
          return sum + light * [0.2126, 0.7152, 0.0722][index]!;
        }, 0);
      }
      function contrast(text: string) {
        const a = luminance(text), b = luminance(style.backgroundColor);
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      }
      return {
        placeholder: contrast(example.color), opacity: Number(example.opacity),
        border: contrast(style.borderTopColor), focus: contrast(style.outlineColor),
      };
    });
    expect.soft(measured.placeholder).toBeGreaterThanOrEqual(4.5);
    expect.soft(measured.opacity).toBe(1);
    expect.soft(measured.border).toBeGreaterThanOrEqual(3);
    expect.soft(measured.focus).toBeGreaterThanOrEqual(3);
    await page.keyboard.type("clarinete");
    const hint = await search.evaluate(input => {
      const node = document.getElementById(input.getAttribute("aria-describedby") ?? "");
      if (!node) return null;
      const box = node.getBoundingClientRect();
      return { text: node.innerText, fits: box.height > 0 && box.width > 0 &&
        node.scrollWidth <= node.clientWidth && node.scrollHeight <= node.clientHeight };
    });
    expect.soft(hint).toMatchObject({ text: /título.*autor.*instrumento.*etiqueta/i, fits: true });
    const clear = panel.getByRole("button", { name: "Limpar filtros" });
    await enter(page, clear);
    await clear.waitFor({ state: "hidden" });
    await focus(search, "Voltar à busca depois de limpar");
    expect(await search.inputValue()).toBe("");
    await page.keyboard.type("flauta");
    expect(await search.inputValue()).toBe("flauta");
  }), 35000);
}
