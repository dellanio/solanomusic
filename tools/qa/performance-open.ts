import { readFileSync } from "node:fs";
import type { Page } from "playwright-core";

// A mesma origem isolada serve as duas navegações. O armazenamento de
// documentos file: não tem o mesmo contrato de uma origem HTTPS.
const url = "https://desempenho.example.test/";

export async function openFixture(page: Page, entry: string, html = readFileSync("dist/index.html")) {
  await page.route("**/*", route => {
    const request = route.request();
    if (request.url() !== url || !request.isNavigationRequest()) return route.abort();
    return route.fulfill({contentType:"text/html; charset=utf-8", body:html});
  });
  const storageKey = "solano:obra:qa-media";
  const seed = `(() => {
    if (window.top !== window || location.href !== "${url}") return;
    const start = performance.now();
    localStorage.setItem("${storageKey}", ${JSON.stringify(entry)});
    localStorage.setItem("solano:atual", "qa-media");
    window.fixtureMs = performance.now() - start;
  })();`;
  // Remover só o preparador. O observador deve acompanhar também a recarga.
  const setup = await page.addInitScript({ content: seed });
  try {
    await page.goto(url, { waitUntil: "load" });
  } finally {
    await setup.dispose();
  }
}
