import { resolve } from "node:path";
import type { Page } from "playwright-core";
import { expect } from "vitest";
import type { Project } from "../../src/core/archive";

// A origem é estável, mas todo o tráfego é atendido pelo teste. Mesmo em
// modo offline o navegador recebe o HTML compilado, sem um servidor externo.
export async function openStored(page: Page, project: Project) {
  const url = "https://partitura.example.test/";
  const setup = url + "preparar";
  await page.route("**/*", route => {
    const requested = route.request().url();
    if (requested === setup)
      return route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Amostra</title>" });
    if (requested === url)
      return route.fulfill({ path: resolve("dist/index.html"), contentType: "text/html; charset=utf-8" });
    return route.abort();
  });
  // Apenas esta navegação prepara os dados. Um script de inicialização
  // repetiria a carga original se a gravação sumisse durante o reload.
  await page.goto(setup);
  await page.evaluate(p => {
    localStorage.setItem("solano:obra:" + p.score.id, JSON.stringify({ project: p, updated: Date.now() }));
    localStorage.setItem("solano:atual", p.score.id);
  }, project);
  await page.goto(url);
}

export async function reloadStored(page: Page, id: string) {
  const read = () => page.evaluate(id => ({
    active: localStorage.getItem("solano:atual"),
    raw: localStorage.getItem("solano:obra:" + id),
  }), id);
  const before = await read();
  expect(before.active).toBe(id);
  expect(before.raw).not.toBeNull();
  await page.reload();
  expect(await read()).toEqual(before);
}
