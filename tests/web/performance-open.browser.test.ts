import { expect, test } from "vitest";
import { openFixture } from "../../tools/qa/performance-open";
import { createScore } from "../../src/web/music";
import { button, current, scene } from "./accessible";
import { reloadStored } from "./stored-project";

test("SM-58 a recarga mede só a revisão salva mesmo sem o marcador da sessão",()=>scene(async page=>{
  await page.setViewportSize({width:1440,height:960});
  const project=createScore("Prova local","flute",4);
  project.score.id="qa-media";
  await openFixture(page,page.url(),JSON.stringify({project,updated:0}));
  expect.soft(await page.evaluate(() => location.origin)).toBe("https://desempenho.example.test");
  expect(await page.evaluate("typeof window.fixtureMs")).toBe("number");
  await button(page,"Renomear partitura").click();
  await page.locator("dialog input[name=value]").fill("Revisão gravada");
  await button(page,"Confirmar").click();
  const saved=await current(page);
  expect(saved.score.title).toBe("Revisão gravada");
  await page.evaluate(()=>sessionStorage.clear());
  await reloadStored(page, project.score.id);
  expect(await page.evaluate("typeof window.fixtureMs")).toBe("undefined");
  expect(await current(page)).toEqual(saved);
  expect(await page.locator(".filename").textContent()).toBe("Revisão gravada");
}),35000);

test("SM-58 a ausência de uma gravação não é mascarada pela preparação",()=>scene(async page=>{
  const project = createScore("Prova de ausência", "flute", 2);
  project.score.id = "qa-media";
  await openFixture(page, page.url(), JSON.stringify({project, updated:0}));
  expect(await current(page)).toEqual(project);
  expect(await page.evaluate(() => navigator.onLine)).toBe(false);
  expect(await page.evaluate(() => location.origin)).toBe("https://desempenho.example.test");
  await page.evaluate(() => localStorage.removeItem("solano:obra:qa-media"));
  await page.reload();
  expect(await page.evaluate(() => localStorage.getItem("solano:obra:qa-media"))).toBeNull();
  expect(await page.evaluate("typeof window.fixtureMs")).toBe("undefined");
}),35000);
