import { chromium } from "playwright-core";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import { readProject } from "../../src/core/archive";

test("a biblioteca local filtra, organiza e duplica a obra escolhida sem alterar as notas", async () => {
  const browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" },
  );
  try {
    const page = await browser.newPage({ viewport: { width: 360, height: 780 } });
    page.setDefaultTimeout(7000);
    const errors: string[] = [];
    page.on("pageerror", e => errors.push(e.message));
    const url = "https://biblioteca.example.test/";
    await page.route("**/*", route => route.request().url() === url
      ? route.fulfill({ path: resolve("dist/index.html"), contentType: "text/html" }) : route.abort());
    const button = (name: string | RegExp) => page.getByRole("button", { name, exact: true });
    const panel = page.locator("dialog");
    const tab = (name: string | RegExp) => panel.getByRole("button", { name, exact: true });
    const search = panel.getByRole("searchbox", { name: "Buscar partituras" });
    await page.goto(url);
    await button("Minhas partituras, SolanoMusic").waitFor();
    // Em 360 px a barra recolhe o botão Salvar. O atalho continua disponível.
    await page.keyboard.press("Control+s");
    const before = await page.evaluate(() => {
      const id = localStorage.getItem("solano:atual");
      return JSON.parse(localStorage.getItem("solano:obra:" + id)!).project;
    });
    await button("Minhas partituras, SolanoMusic").click();
    expect(await search.count()).toBe(1);
    await search.fill("CLARINETE");
    const original = panel.locator("article").filter({ hasText: "Estudos de ritmo" });
    expect(await original.count()).toBe(1);
    await search.fill("instrumento inexistente");
    expect(await original.count()).toBe(0);
    await search.fill("");
    await tab("Ações da partitura").click();
    await tab("Mover e etiquetar").click();
    await panel.getByLabel("Pasta", { exact: true }).fill("Oficina");
    await panel.getByLabel("Etiquetas separadas por vírgula").fill("Prática, articulação");
    await tab("Guardar organização").click();
    await tab("Adicionar aos favoritos").click();
    await page.reload();
    await button("Minhas partituras, SolanoMusic").click();
    await search.fill("pratica articulacao");
    await tab("Favoritos").click();
    await panel.getByLabel("Filtrar por pasta").selectOption({ label: "Oficina" });
    await tab("Remover dos favoritos").waitFor();
    await tab("Ações da partitura").click();
    await tab("Renomear").click();
    await panel.getByLabel("Nome da partitura", { exact: true }).fill("Linha de estudo");
    for (const width of [320, 360, 768, 1440]) {
      await page.setViewportSize({ width, height: 780 });
      const overflow = await page.locator("dialog, .lib-body, .library-panel").evaluateAll(
        items => items.map(node => node.scrollWidth - node.clientWidth));
      const details = overflow.some(Boolean) ? await page.locator(".lib-body").evaluate(body => {
        const right = body.getBoundingClientRect().left + body.clientWidth - body.scrollLeft;
        const nodes = Array.from(body.querySelectorAll("*"))
          .filter(node => node.getBoundingClientRect().right > right + 0.5 ||
            (node.clientWidth && node.scrollWidth > node.clientWidth))
          .slice(0, 16).map(node => [node.tagName, node.classList.value,
            Math.round(node.getBoundingClientRect().right - right), node.scrollWidth - node.clientWidth]);
        return { scrollLeft: body.scrollLeft, nodes };
      }) : [];
      // Verificar todas as larguras e as ações seguintes, preservando cada falha de geometria.
      expect.soft(overflow, width + " px " + JSON.stringify(details)).toEqual([0, 0, 0]);
    }
    await page.setViewportSize({ width: 360, height: 780 });
    await tab("Guardar título").click();
    await panel.waitFor({ state: "hidden" });
    await button("Minhas partituras, SolanoMusic").click();
    await tab("Ações da partitura").click();
    await tab("Duplicar").click();
    await panel.waitFor({ state: "hidden" });
    const copy = await page.evaluate(() => {
      const id = localStorage.getItem("solano:atual");
      return JSON.parse(localStorage.getItem("solano:obra:" + id)!).project;
    });
    expect(copy.score.title).toBe("Linha de estudo (cópia)");
    expect(copy.score.id).not.toBe(before.score.id);
    expect(copy.score.parts).toEqual(before.score.parts);
    await button("Minhas partituras, SolanoMusic").click();
    await tab("Favoritos").click();
    await tab("Ações da partitura").click();
    const [file] = await Promise.all([page.waitForEvent("download"), tab(/^Baixar \.solano,/).click()]);
    const source = await readProject(await readFile(await file.path()));
    if (source.status !== "ok") throw new Error("Projeto incompatível.");
    expect(source.project.score.id).toBe(before.score.id);
    expect(source.project.score.title).toBe("Linha de estudo");
    expect(source.project.score.parts).toEqual(before.score.parts);
    await tab("Mover Linha de estudo para a lixeira").click();
    await tab("Confirmar envio à lixeira").click();
    await tab("Lixeira").click();
    await tab("Restaurar Linha de estudo").click();
    await panel.getByRole("button", { name: /Linha de estudo.*Oficina/ }).waitFor();
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
}, 45000);
