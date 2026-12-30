import { mkdir } from "node:fs/promises";
import { expect, test } from "vitest";
import { button, dialog, enter, focus, scene, tab } from "./accessible";

for (const width of [360, 1440]) {
  test("SM-57 a biblioteca começa antes de Importar e da busca em " + width + " px", () => scene(async page => {
    await page.setViewportSize({ width, height: width === 360 ? 800 : 960 });
    const trigger = button(page, "Minhas partituras, SolanoMusic");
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
    await enter(page, button(page, "Minhas partituras, SolanoMusic"));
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

test("SM-57 renomear e cancelar mantém o teclado na partitura escolhida", () => scene(async page => {
  await page.keyboard.press("Control+s");
  await enter(page, button(page, "Minhas partituras, SolanoMusic"));
  const actions = button(page, "Ações da partitura");
  await enter(page, actions);
  await enter(page, button(page, "Renomear"));
  const title = page.getByRole("textbox", { name: "Nome da partitura" });
  await focus(title, "Editar o nome");
  await enter(page, button(page, "Cancelar alteração"));
  await focus(actions, "Voltar à mesma ficha");
}), 35000);

test("SM-57 corrigir a pasta e as etiquetas sem perder a digitação e voltar ao resultado", () => scene(async page => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.keyboard.press("Control+s");
  await enter(page, button(page, "Minhas partituras, SolanoMusic"));
  const panel = dialog(page, "Minhas partituras");
  const actions = button(page, "Ações da partitura");
  await enter(page, actions);
  await enter(page, button(page, "Mover e etiquetar"));
  const folder = panel.getByLabel("Pasta", { exact: true });
  const tags = panel.getByLabel("Etiquetas separadas por vírgula");
  const save = button(page, "Guardar organização");
  await focus(folder, "Editar a pasta");
  await folder.fill("Oficina/Classe");
  await tags.fill("Aula, aula");
  await enter(page, save);
  await focus(folder, "Voltar à pasta inválida");
  expect.soft(await folder.getAttribute("aria-invalid")).toBe("true");
  const alert = panel.getByRole("alert");
  await alert.waitFor();
  expect.soft(await alert.innerText()).toMatch(/pasta/i);
  expect.soft(await alert.evaluate(element => {
    const rect = element.getBoundingClientRect();
    const parent = element.closest(".lib-body")!.getBoundingClientRect();
    return rect.top >= parent.top && rect.bottom <= parent.bottom;
  })).toBe(true);
  expect(await tags.inputValue()).toBe("Aula, aula");
  await folder.fill("Oficina");
  await enter(page, save);
  await focus(tags, "Voltar às etiquetas repetidas");
  expect.soft(await tags.getAttribute("aria-invalid")).toBe("true");
  expect.soft(await alert.innerText()).toMatch(/etiquetas/i);
  await tags.fill("Aula, canto");
  await enter(page, save);
  await panel.getByText("Organização guardada.").waitFor();
  await focus(actions, "A organização mantém o foco na ficha");
  await panel.getByRole("article").getByText("Aula · canto").waitFor();
  const select = panel.getByLabel("Filtrar por pasta");
  await select.selectOption({ label: "Oficina" });
  await enter(page, actions);
  await enter(page, button(page, "Mover e etiquetar"));
  await folder.fill("");
  await enter(page, save);
  await actions.waitFor({ state: "hidden" });
  await focus(panel.getByRole("searchbox"), "A ficha saiu da pasta filtrada");
}), 35000);

test("SM-57 alternar o favorito preserva a posição mesmo se a partitura sair da lista", () => scene(async page => {
  await page.keyboard.press("Control+s");
  await enter(page, button(page, "Minhas partituras, SolanoMusic"));
  const favorites = button(page, "Favoritos");
  const remove = button(page, "Remover dos favoritos");
  await enter(page, button(page, "Adicionar aos favoritos"));
  await remove.waitFor();
  await focus(remove, "A estrela permanece em foco");
  await favorites.click();
  await enter(page, remove);
  await remove.waitFor({ state: "hidden" });
  await focus(favorites, "Retorno ao filtro Favoritos");
}), 35000);

test("SM-57 renomear outra obra mantém o foco na ficha que mudou de revisão", () => scene(async page => {
  await page.keyboard.press("Control+s");
  const library = button(page, "Minhas partituras, SolanoMusic");
  await enter(page, library);
  const panel = dialog(page, "Minhas partituras");
  await enter(page, button(page, "Ações da partitura"));
  await enter(page, button(page, "Duplicar"));
  await panel.waitFor({ state: "hidden" });
  await page.keyboard.press("Control+s");
  await library.click();
  const original = panel.getByRole("article", { name: "Estudos de ritmo", exact: true });
  await original.getByRole("button", { name: "Ações da partitura" }).click();
  await enter(page, button(page, "Renomear"));
  await panel.getByLabel("Nome da partitura").fill("Outro título");
  await enter(page, button(page, "Guardar título"));
  const updated = panel.getByRole("article", { name: "Outro título", exact: true });
  await focus(updated.getByRole("button", { name: "Ações da partitura" }), "A ficha renomeada continua visível");
}), 35000);

test("SM-57 uma falha de cota mostra o erro e mantém a organização para nova tentativa", () => scene(async page => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.keyboard.press("Control+s");
  await enter(page, button(page, "Minhas partituras, SolanoMusic"));
  await enter(page, button(page, "Ações da partitura"));
  await enter(page, button(page, "Mover e etiquetar"));
  const panel = dialog(page, "Minhas partituras");
  const folder = panel.getByLabel("Pasta", { exact: true });
  await folder.fill("Oficina");
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, data) {
      if (key.startsWith("solano:ficha:")) {
        Storage.prototype.setItem = write;
        throw new DOMException("Limite de teste", "QuotaExceededError");
      }
      write.call(this, key, data);
    };
  });
  const save = button(page, "Guardar organização");
  await enter(page, save);
  const alert = panel.getByRole("alert");
  await alert.waitFor();
  await focus(alert, "Ler a falha antes de tentar novamente");
  expect.soft(await alert.innerText()).toMatch(/espaço/i);
  expect(await folder.inputValue()).toBe("Oficina");
  await enter(page, save);
  await panel.getByText("Organização guardada.").waitFor();
}), 35000);
