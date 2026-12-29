import type { Page } from "playwright-core";

export async function openFixture(page: Page, url: string, entry: string) {
  const storageKey = "solano:obra:qa-media";
  const seed = `(() => {
    if (location.protocol !== "file:" || sessionStorage.getItem("qa-media-inicializada")) return;
    const start = performance.now();
    localStorage.setItem("${storageKey}", ${JSON.stringify(entry)});
    localStorage.setItem("solano:atual", "qa-media");
    sessionStorage.setItem("qa-media-inicializada", "1");
    window.fixtureMs = performance.now() - start;
  })();`;
  await page.addInitScript({ content: seed });
  await page.goto(url, { waitUntil: "load" });
}
