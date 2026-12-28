import { chromium } from "playwright-core";
import { expect, test } from "vitest";
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { unzipSync } from "fflate";
import { readProject } from "../../src/core/archive";

test("histórico local não substitui o original e o ZIP reabre sem rede nem login", async () => {
  const browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" },
  );
  const dir = await mkdtemp(join(tmpdir(), "aula-solano-"));
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.setDefaultTimeout(5000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const url = "https://escola.example.test/";
    await page.route("**/*", (route) =>
      route.request().url() === url
        ? route.fulfill({ path: resolve("dist/index.html"), contentType: "text/html" })
        : route.abort(),
    );
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    await page.goto(url);
    await button("Salvar").click();
    await button("Minhas partituras").click();
    await button("Histórico").click();
    await button("Guardar versão").click();
    await page.getByText("Versão guardada neste navegador.").waitFor();
    await button("Fechar").click();
    await button("Renomear partitura").click();
    await page.locator('[name="value"]').fill("Parte revisada");
    await button("Confirmar").click();
    await page.reload();
    await button("Minhas partituras").click();
    await button("Histórico").click();
    await page.getByRole("button", { name: /Restaurar como cópia/ }).click();
    await button("Renomear partitura").getByText("Estudos de ritmo (cópia)").waitFor();
    await button("Minhas partituras").click();
    await page.getByRole("button", { name: /Parte revisada/ }).waitFor();
    for (const width of [320, 360, 390, 768, 921, 1024, 1240, 1440]) {
      await page.setViewportSize({ width, height: 780 });
      expect(
        await page
          .locator(".topbar, dialog,.lib-body")
          .evaluateAll((elements) => elements.map((e) => e.scrollWidth - e.clientWidth)),
        String(width),
      ).toEqual([0, 0, 0]);
    }
    await page.setViewportSize({ width: 360, height: 780 });
    await button("Conta").click();
    await page.getByText("Modo local", { exact: true }).waitFor();
    await button("Drive").click();
    await button("Baixar projeto editável").waitFor();
    await button("Biblioteca").click();
    const zip = page.waitForEvent("download");
    await button("Preparar aula offline").click();
    const files = unzipSync(await readFile(await (await zip).path()));
    expect(Object.keys(files).sort()).toEqual(["Como abrir.txt", "Partitura.solano", "SolanoMusic.html"]);
    const part = await readProject(files["Partitura.solano"]!);
    if (part.status === "unsupported") throw new Error(part.message);
    expect(part.project.score.title).toBe("Estudos de ritmo (cópia)");
    expect(Buffer.compare(files["SolanoMusic.html"]!, await readFile("dist/index.html"))).toBe(0);
    const path = join(dir, "SolanoMusic.html");
    await writeFile(path, files["SolanoMusic.html"]!);
    await page.unrouteAll();
    await page.context().setOffline(true);
    await page.goto(pathToFileURL(path).href);
    await button("Minhas partituras").click();
    expect(await button("Preparar aula offline").count()).toBe(0);
    await page
      .locator('input[type="file"]')
      .setInputFiles({
        name: "Partitura.solano",
        mimeType: "application/octet-stream",
        buffer: Buffer.from(files["Partitura.solano"]!),
      });
    await page.locator(".piece").filter({ hasText: "Estudos de ritmo (cópia)" }).waitFor();
    await page.locator(".staff svg").first().waitFor();
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
    await rm(dir, { recursive: true, force: true });
  }
}, 60000);
