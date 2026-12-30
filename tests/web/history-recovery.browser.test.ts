import { expect, test } from "vitest";
import { writeProject } from "../../src/core/archive";
import { createScore } from "../../src/web/music";
import { button, current, dialog, duet, scene } from "./accessible";

test("SM-27 · antes de mudar estrutura, importar ou restaurar, conservar a obra local", () => scene(async page => {
  await duet(page);
  const original = await current(page);
  const key = "solano:marcos:" + original.score.id;
  await button(page, "Página").click();
  await button(page, "Compassos").click();
  const panel = dialog(page, "Estrutura dos compassos");
  await panel.getByRole("combobox", { name: "Operação", exact: true }).selectOption({ label: "Inserir depois" });
  await button(page, "Ver prévia").click();
  expect(await page.evaluate(k => localStorage.getItem(k), key)).toBeNull();
  await button(page, "Aplicar alteração").click();
  await panel.waitFor({ state: "hidden" });
  const altered = await current(page);
  const marks = () => page.evaluate(k => JSON.parse(localStorage.getItem(k) ?? "[]"), key);
  expect(await marks()).toMatchObject([{ reason: "structure", project: original }]);
  const other = await writeProject(createScore("Outra obra", "flute", 1));
  await page.locator("input[type=file]").setInputFiles({
    name: "outra.solano", mimeType: "application/octet-stream", buffer: Buffer.from(other),
  });
  await page.waitForFunction(id => localStorage.getItem("solano:atual") !== id, original.score.id);
  expect(await marks()).toMatchObject([{ reason: "import", project: altered }, { reason: "structure" }]);
  await button(page, "Minhas partituras, SolanoMusic").click();
  await page.getByRole("button", { name: /Dueto local.*Revisão/i }).first().click();
  await button(page, "Minhas partituras, SolanoMusic").click();
  await button(page, "Histórico").click();
  await page.getByRole("button", { name: /Restaurar como cópia.*Antes de alterar a estrutura/ }).click();
  expect((await current(page)).score.parts).toEqual(original.score.parts);
  expect(await marks()).toMatchObject([{ reason: "restore", project: altered }, { reason: "import" }, { reason: "structure" }]);
}), 35000);

test("SM-27 · recuperar o último marco íntegro após dano no original e no marco mais novo", () => scene(async page => {
  await duet(page);
  const original = await current(page);
  const id = original.score.id;
  await button(page, "Minhas partituras, SolanoMusic").click();
  await button(page, "Histórico").click();
  await button(page, "Guardar versão").click();
  await page.getByText(/Versão guardada neste navegador/).waitFor();
  await page.evaluate(id => {
    const key = "solano:marcos:" + id;
    const previous = JSON.parse(localStorage.getItem(key)!);
    localStorage.setItem(key, JSON.stringify([{ id: "inválido", updated: Date.now(), project: {} }, ...previous]));
    localStorage.setItem("solano:obra:" + id, "{");
  }, id);
  await page.reload();
  await page.setViewportSize({ width: 360, height: 760 });
  await button(page, "Minhas partituras, SolanoMusic").click();
  await page.getByText(/Obra local danificada/).waitFor();
  await page.getByText(/Último marco íntegro.*Dueto local/).waitFor();
  await button(page, "Recuperar marco como cópia").click();
  const copy = await current(page);
  expect(copy.score.parts).toEqual(original.score.parts);
  expect(copy.score.id).not.toBe(id);
  expect(await page.evaluate(id => localStorage.getItem("solano:obra:" + id), id)).toBe("{");
}), 35000);
