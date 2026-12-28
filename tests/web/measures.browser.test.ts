import { expect, test } from "vitest";
import type { Page } from "playwright-core";
import { button, check, current, dialog, duet, scene } from "./accessible";

async function openMeasures(page: Page) {
  await button(page, "Página").click();
  await dialog(page, "Página e exercícios").getByRole("button", { name: "Compassos", exact: true }).click();
  const panel = dialog(page, "Estrutura dos compassos");
  await panel.waitFor();
  return panel;
}

test("insere colunas no dueto em uma única revisão depois da prévia e permite desfazer", () => scene(async page => {
  await duet(page);
  const before = await current(page);
  const panel = await openMeasures(page);
  await panel.getByLabel("Operação", { exact: true }).selectOption({ label: "Inserir depois" });
  await panel.getByLabel("Quantidade de compassos").fill("2");
  await button(page, "Ver prévia").click();
  await panel.getByText(/2 partes/).first().waitFor();
  expect(await current(page)).toEqual(before);
  await check(page, "compassos-previa");
  await button(page, "Aplicar alteração").click();
  await panel.waitFor({ state: "hidden" });
  const after = await current(page);
  expect(after.score.revision).toBe(before.score.revision + 1);
  for (const [i, part] of after.score.parts.entries()) {
    expect(part.measures).toHaveLength(before.score.parts[i]!.measures.length + 2);
    expect(part.measures[3]!.id).toBe(before.score.parts[i]!.measures[1]!.id);
  }
  await button(page, "Desfazer").click();
  expect((await current(page)).score.parts).toEqual(before.score.parts);
}), 35000);

test("a prévia de exclusão exige confirmação e fica inválida ao trocar de compasso", () => scene(async page => {
  await duet(page);
  const before = await current(page);
  const panel = await openMeasures(page);
  await panel.getByLabel("Operação", { exact: true }).selectOption({ label: "Excluir" });
  await button(page, "Ver prévia").click();
  expect(await button(page, "Aplicar alteração").isDisabled()).toBe(true);
  await panel.getByRole("checkbox", { name: /Confirmo a exclusão/ }).check();
  expect(await button(page, "Aplicar alteração").isEnabled()).toBe(true);
  await panel.getByLabel("Posição na grade", { exact: true }).fill("2");
  expect(await button(page, "Aplicar alteração").count()).toBe(0);
  await panel.getByRole("button", { name: "Cancelar", exact: true }).click();
  expect(await current(page)).toEqual(before);
}), 35000);
