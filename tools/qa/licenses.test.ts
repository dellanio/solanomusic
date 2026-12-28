import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { chromium } from "playwright-core";
import editor from "../../vite.config";
import press from "../../vite.press";

const packages = [
  "react",
  "react-dom",
  "scheduler",
  "lucide-react",
  "fflate",
  "zod",
  "vexflow",
  "structured-clone-es",
  "@fontsource/lora",
  "@fontsource-variable/inter",
  "@breezystack/lamejs",
  "pdf-lib",
  "@pdf-lib/fontkit",
  "@pdf-lib/standard-fonts",
  "@pdf-lib/upng",
  "saxes",
  "xmlchars",
  "pako",
  "tslib",
  "pdf-lib/node_modules/tslib",
  "firebase",
  "@firebase/app",
  "@firebase/auth",
  "@firebase/component",
  "@firebase/util",
  "@firebase/logger",
  "idb"
];
type Audit = {
  notices: () => string;
  attachNotices: (html: string) => string;
  reviewModule: (id: string) => void;
  verifyTerms: (name: string, version: string, terms: string) => void;
};
const audit = import.meta.glob<Audit>("./licenses.ts", { eager: true })["./licenses.ts"];

test("SM-61 registra os termos que acompanham as versões instaladas", () => {
  for (const entry of packages) {
    const dir = join("node_modules", entry);
    const p = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    const files = readdirSync(dir).filter(file => /^(license|licence|copying|notice|copyright|authors|changelog)/i.test(file));
    const headers = files.flatMap(file => {
      if (/^licenses$/i.test(file)) return readdirSync(join(dir, file));
      if (/^changelog/i.test(file)) return [];
      return [file + " " + readFileSync(join(dir, file), "utf8").trim().slice(0, 75).replace(/\s+/g, " ")];
    });
    console.log("SM61-PACKAGE", entry, p.version, p.license, headers.join(" | "));
  }
  expect(existsSync("tools/documentacao/fontes/lora/OFL.txt")).toBe(true);
  expect(existsSync("tools/documentacao/fontes/inter/OFL.txt")).toBe(true);
});

test("editor e impressão incluem o mesmo inventário, inclusive nos workers", () => {
  for (const config of [editor, press]) {
    expect(config.plugins?.flat(Infinity).some(plugin =>
      !!plugin && "name" in plugin && plugin.name === "solano-licencas")).toBe(true);
    expect(config.worker?.plugins).toBeTypeOf("function");
  }
});

test("nenhuma versão embarcada fica sem crédito, inclusive as duas versões de tslib", () => {
  expect(audit?.notices).toBeTypeOf("function");
  const text = audit!.notices();
  for (const entry of packages) {
    const p = JSON.parse(readFileSync(join("node_modules", entry, "package.json"), "utf8"));
    expect(text, entry).toContain(p.name + "@" + p.version);
  }
  expect(text).toContain(readFileSync("LICENSE", "utf8").trim());
  for (const source of ["GNU LESSER GENERAL PUBLIC LICENSE", "GNU GENERAL PUBLIC LICENSE",
      "Bravura", "Lora Project Authors", "Inter Project Authors", "Apache License",
      "Feather", "Alex Zhukov", "npm run build"]) expect(text).toContain(source);
  expect(text).not.toContain("firebase-admin@");
});

test("um módulo fora do inventário ou ativo musical sem ficha impede a distribuição", () => {
  expect(audit?.reviewModule).toBeTypeOf("function");
  for (const id of ["src/web/App.tsx", "\0vite/preload-helper.js", "src/press/main.ts",
      "/app/node_modules/@pdf-lib/fontkit/dist/fontkit.es.js", "/app/node_modules/pdf-lib/node_modules/tslib/tslib.js",
      "C:\\src\\node_modules\\vexflow\\build\\esm\\src\\fonts\\bravura.js?raw",
      "/app/tools/documentacao/fontes/inter/Inter_400Regular.ttf?inline"]) {
    expect(() => audit!.reviewModule(id)).not.toThrow();
  }
  for (const id of ["/app/node_modules/fora-do-inventario/index.js", "/app/node_modules/react/node_modules/novo/index.js",
      "C:\\src\\node_modules\\@terceiro\\leitor\\lib.js?worker", "/app/src/web/timbre.wav?inline",
      "/app/src/press/fonte.ttf", "/app/src/web/banco.sf2"]) {
    expect(() => audit!.reviewModule(id)).toThrow(/inventário|licença|autorização/i);
  }
});

test("mudança de versão ou de termos exige nova conferência", () => {
  expect(audit?.verifyTerms).toBeTypeOf("function");
  expect(() => audit!.verifyTerms("react", "19.3.1", "MIT")).not.toThrow();
  expect(() => audit!.verifyTerms("react", "19.3.2", "MIT")).toThrow();
  expect(() => audit!.verifyTerms("react", "19.3.1", "")).toThrow();
  expect(() => audit!.verifyTerms("react", "19.3.1", "GPL-3.0-only")).toThrow();
});

test.runIf(process.env.GITHUB_ACTIONS || process.env.CHROME_PATH)(
  "SM-61 avisos offline abrem com Enter e devolvem foco à Ajuda com Escape e Fechar",
  async () => {
    expect(audit?.attachNotices).toBeTypeOf("function");
    const browser = await chromium.launch(process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
    try {
      const page = await browser.newPage({ offline: true, viewport: { width: 360, height: 740 } });
      const calls: string[] = [];
      page.on("request", req => calls.push(req.url()));
      const html = '<!doctype html><html lang="pt-BR"><body><dialog id="ajuda">' +
        '<a href="#licencas">Licenças · LAME LGPLv3</a></dialog></body></html>';
      await page.setContent(audit!.attachNotices(html));
      await page.evaluate(() => document.querySelector<HTMLDialogElement>("#ajuda")!.showModal());
      const link = page.getByRole("link", { name: /licenças/i });
      const dialog = page.getByRole("dialog", { name: /licenças/i });
      await link.focus();
      for (const key of ["Escape", "Enter"]) {
        await page.keyboard.press("Enter");
        await dialog.waitFor({ timeout: 2000 });
        expect(await dialog.getByRole("button", { name: /fechar/i }).evaluate(el => el === document.activeElement))
          .toBe(true);
        expect(await dialog.locator("pre").textContent()).toContain("GNU LESSER GENERAL PUBLIC LICENSE");
        expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
        await page.keyboard.press(key);
        await dialog.waitFor({ state: "hidden", timeout: 2000 });
        expect(await link.evaluate(el => el === document.activeElement)).toBe(true);
      }
      expect(calls).toEqual([]);
    } finally {
      await browser.close();
    }
  }, 20_000,
);
