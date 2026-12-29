import type { Page } from "playwright-core";

export async function openFixture(page: Page, url: string, entry: string) {
  const storageKey = "solano:obra:qa-media";
  const seed = `(() => {
    if (location.protocol !== "file:") return;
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
