import { expect, test } from "vitest";
import { openFixture } from "../../tools/qa/performance-open";
import { createScore } from "../../src/web/music";
import { button, current, scene } from "./accessible";

test("SM-58 a recarga mede só a revisão salva mesmo sem o marcador da sessão",()=>scene(async page=>{
  await page.setViewportSize({width:1440,height:960});
  const project=createScore("Prova local","flute",4);
  project.score.id="qa-media";
  await openFixture(page,page.url(),JSON.stringify({project,updated:0}));
  await button(page,"Renomear partitura").click();
  await page.locator("dialog input[name=value]").fill("Revisão gravada");
  await button(page,"Confirmar").click();
  const saved=await current(page);
  expect(saved.score.title).toBe("Revisão gravada");
  await page.evaluate(()=>sessionStorage.clear());
  await page.reload();
  expect(await page.evaluate("typeof window.fixtureMs")).toBe("undefined");
  expect(await current(page)).toEqual(saved);
  expect(await page.locator(".filename").textContent()).toBe("Revisão gravada");
}),35000);
