import { mkdir } from "node:fs/promises";
import { expect, test } from "vitest";
import { createScore } from "../../src/web/music";
import { openStored } from "./stored-project";
import { button, check, current, dialog, duet, scene } from "./accessible";

test("troca a unidade de referência e indica um andamento final para a coluna inteira do dueto", () => scene(async page => {
  await duet(page);
  const before = await current(page);
  await button(page, /^Andamento/).click();
  const panel = dialog(page, "Andamento");
  await panel.locator('select[name="scope"]').selectOption("local");
  await panel.getByLabel("Batidas por minuto").fill("80");
  await panel.getByRole("combobox", { name: "Unidade de andamento", exact: true }).selectOption("3/8");
  await panel.getByLabel("Andamento no fim do compasso", { exact: true }).fill("60");
  await panel.getByText(/120.*90.*semínimas/i).first().waitFor();
  await check(page, "andamento-unidade");
  await mkdir("build/qa", { recursive: true });
  await page.screenshot({ path: "build/qa/pulso-720.png", scale: "css" });
  await button(page, "Confirmar").click();
  await panel.waitFor({ state: "hidden" });
  const after = await current(page);
  for (const part of after.score.parts) {
    expect(part.measures[0]).toMatchObject({ bpm: 80, tempoUnit: [3, 8], tempoTo: 60 });
  }
  const tempo = page.locator('[data-tempo-mark="80"][data-unit="3/8"][data-target="60"]');
  expect(await tempo.count()).toBe(1);
  await page.setViewportSize({ width:1440, height:960 });
  await page.screenshot({ path: "build/qa/variacao-1440.png", scale: "css" });
  await button(page, "Desfazer").click();
  expect(await current(page)).toEqual(before);
}), 35000);

test("o aviso de Coda ausente leva à referência impressa e oferece a ordem linear em 360 px", () => scene(async page => {
  await duet(page);
  // A obra de controle é criada neste contexto isolado, sem login ou rede.
  await page.evaluate(() => {
    const id = "solano:obra:" + localStorage.getItem("solano:atual");
    const local = JSON.parse(localStorage.getItem(id)!);
    for (const part of local.project.score.parts) part.measures[2].startNumber = 12;
    local.project.score.parts[0].measures[2].voices[0].events[0].marks = ["toCoda"];
    localStorage.setItem(id, JSON.stringify(local));
  });
  await page.reload();
  await page.locator(".staff svg").first().waitFor();
  await button(page, "Mixagem").click();
  const panel = dialog(page, "Mixagem");
  await panel.getByRole("alert").filter({ hasText: "Coda" }).waitFor();
  await button(page, "Ir ao compasso 12").click();
  await panel.waitFor({ state: "hidden" });
  await page.getByRole("button", { name: /^Ir para compasso e tempo/ }).filter({ hasText: /Compasso 12/ }).waitFor();
  await button(page, "Mixagem").click();
  await panel.getByLabel("Tocar sem saltos").check();
  await panel.getByText("Ordem de execução e velocidade", { exact: true }).click();
  await panel.locator(".route").filter({ hasText: "12 → 13" }).waitFor();
  await check(page, "forma-linear");
  await mkdir("build/qa", { recursive: true });
  await page.screenshot({ path: "build/qa/forma-360.png", scale: "css" });
}, true), 35000);

test("a volta extensa acompanha três compassos na grade e a casa final não vaza para a segunda pauta", () => scene(async page => {
  await duet(page);
  await page.evaluate(() => {
    const id = "solano:obra:" + localStorage.getItem("solano:atual");
    const local = JSON.parse(localStorage.getItem(id)!);
    const bars = local.project.score.parts[0].measures;
    bars[1].voices[0].events[0].marks = ["volta1"];
    bars[3].bar = "repeatEnd";
    bars[4].voices[0].events[0].marks = ["volta2"];
    localStorage.setItem(id, JSON.stringify(local));
  });
  await page.reload();
  await page.locator(".staff svg").first().waitFor();
  expect(await page.locator("[data-ending]").evaluateAll(nodes => nodes.map(n => n.getAttribute("data-ending"))))
    .toEqual(["1-start", "1-middle", "1-end", "2-single"]);
  await page.setViewportSize({ width:1440, height:960 });
  await mkdir("build/qa", { recursive: true });
  await page.screenshot({ path: "build/qa/casas-1440.png", scale: "css" });
}), 35000);

for (const width of [360, 1440]) test("M10 · distinguir o compasso 2 do segundo exercício em " + width + " px", () => scene(async page => {
  await page.setViewportSize({ width, height:width === 360 ? 800 : 960 });
  const p = createScore("Duas leituras", "flute", 7);
  const m = p.score.parts[0]!.measures;
  p.layouts.breaks = [m[0]!.id, m[3]!.id];
  m[3]!.startNumber = 1;
  m[3]!.voices[0]!.events[0]!.marks = ["segno"];
  m[4]!.voices[0]!.events[0]!.marks = ["volta1", "toCoda"];
  m[4]!.bar = "repeatEnd";
  m[5]!.voices[0]!.events[0]!.marks = ["volta2", "ds"];
  m[6]!.voices[0]!.events[0]!.marks = ["coda"];
  await openStored(page, p);
  await page.locator(".workspace .staff svg").first().waitFor();
  const reason = /Compasso 2 \(posição 5\).*Coda.*primeira casa/i;
  await button(page, "Mixagem").first().click();
  const mixer = dialog(page, "Mixagem");
  expect(await mixer.getByRole("alert").innerText()).toMatch(reason);
  expect(await mixer.locator(".route").count()).toBe(0);
  await check(page, "salto-localizado-" + width);
  await mkdir("build/qa", { recursive: true });
  await page.screenshot({ path: "build/qa/salto-localizado-" + width + ".png", scale: "css" });
  await button(page, "Ir ao compasso 2").click();
  await mixer.waitFor({ state:"hidden" });
  await button(page, /^Ir para compasso e tempo/).click();
  const position = dialog(page, "Posição na partitura");
  expect(await position.locator('[name="measure"]').inputValue()).toBe("5");
  await button(page, "Cancelar").click();
  await button(page, "Exportar").first().click();
  const panel = dialog(page, "Exportar");
  expect(await panel.getByRole("alert").filter({hasText:reason}).count()).toBeGreaterThan(0);
  expect(await button(page, /^Baixar MIDI,/).isDisabled()).toBe(true);
  await panel.locator("summary").filter({ hasText:/Obra inteira/ }).click();
  await panel.getByLabel("Ignorar repetições e saltos").check();
  expect(await button(page, /^Baixar MIDI,/).isEnabled()).toBe(true);
  expect(await current(page)).toEqual(p);
}, width === 360), 35000);
