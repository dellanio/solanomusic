import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import editor from "../../vite.config";
import press from "../../vite.press";
import * as audit from "./licenses";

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
  "idb",
];

test("SM-61 as versões e integridades conferidas correspondem à instalação travada", () => {
  const manifest = JSON.parse(readFileSync("tools/qa/licenses/packages.json", "utf8"));
  const locked = JSON.parse(readFileSync("package-lock.json", "utf8")).packages;
  expect(Object.keys(manifest).sort()).toEqual([...packages].sort());
  for (const entry of packages) {
    const pkg = locked["node_modules/" + entry];
    expect(manifest[entry]).toEqual({ version: pkg.version, license: pkg.license, integrity: pkg.integrity });
  }
});

test("editor e impressão incluem o mesmo inventário, inclusive nos workers", () => {
  for (const config of [editor, press]) {
    const names = (plugins: unknown[]) => plugins.flat(Infinity)
      .map(plugin => (plugin as { name?: string }).name);
    expect(names(config.plugins ?? [])).toEqual(expect.arrayContaining(["solano-licencas", "solano-inventario"]));
    expect(names(config.worker?.plugins?.() ?? [])).toContain("solano-inventario");
  }
});

test("nenhuma versão embarcada fica sem crédito, inclusive as duas versões de tslib", () => {
  const text = audit.notices();
  for (const entry of packages.filter(name => name !== "@pdf-lib/fontkit")) {
    const p = JSON.parse(readFileSync(join("node_modules", entry, "package.json"), "utf8"));
    expect(text, entry).toContain(p.name + "@" + p.version);
  }
  expect(text).toContain(readFileSync("LICENSE", "utf8").trim());
  for (const source of ["GNU LESSER GENERAL PUBLIC LICENSE", "GNU GENERAL PUBLIC LICENSE",
      "Bravura", "Lora Project Authors", "Inter Project Authors", "Apache License",
      "Feather", "Alex Zhukov", "npm run build"]) expect(text).toContain(source);
  expect(text).not.toContain("firebase-admin@");
  expect(text).not.toContain(readFileSync("tools/qa/licenses/fontkit.txt", "utf8").trim());
  for (const file of ["saxes-6.0.0.txt", "firebase.txt", "LGPL-3.0.txt"]) {
    expect(text).toContain(readFileSync("tools/qa/licenses/" + file, "utf8").trim());
  }
  expect(text).toContain("This notice may not be removed");
  const pressHtml = audit.attachNotices("<body></body>", false);
  expect(pressHtml).toContain("GNU GENERAL PUBLIC LICENSE");
  expect(pressHtml).not.toContain("<script");
});

test("um módulo fora do inventário ou ativo musical sem ficha impede a distribuição", () => {
  for (const id of ["src/web/App.tsx", "\0vite/preload-helper.js", "src/press/main.ts",
      "/app/node_modules/pdf-lib/node_modules/tslib/tslib.js",
      "C:\\src\\node_modules\\vexflow\\build\\esm\\src\\fonts\\bravura.js?raw",
      "/app/tools/documentacao/fontes/inter/Inter_400Regular.ttf?inline"]) {
    expect(() => audit.reviewModule(id)).not.toThrow();
  }
  for (const id of ["/app/node_modules/fora-do-inventario/index.js", "/app/node_modules/react/node_modules/novo/index.js",
      "C:\\src\\node_modules\\@terceiro\\leitor\\lib.js?worker", "/app/src/web/timbre.wav?inline",
      "/app/src/press/fonte.ttf", "/app/src/web/banco.sf2"]) {
    expect(() => audit.reviewModule(id)).toThrow(/inventário|licença|autorização/i);
  }
});

test("mudança de versão ou de termos exige nova conferência", () => {
  expect(() => audit.verifyTerms("react", "19.3.1", "MIT")).not.toThrow();
  expect(() => audit.verifyTerms("react", "19.3.2", "MIT")).toThrow();
  expect(() => audit.verifyTerms("react", "19.3.1", "")).toThrow();
  expect(() => audit.verifyTerms("react", "19.3.1", "GPL-3.0-only")).toThrow();
});

test("SM-61 · o inventário do servidor acompanha todas as dependências de produção do lock", () => {
  const lock = JSON.parse(readFileSync("package-lock.json", "utf8")) as {
    packages: Record<string, { version: string; license?: string; dev?: boolean; optional?: boolean }>;
  };
  const expected = Object.entries(lock.packages)
    .filter(([path, item]) => path && !item.dev)
    .map(([path, item]) => [path, item.version, item.license ?? "sem campo", item.optional ? "sim" : "não"].join("\t"));
  const [header, ...rows] = readFileSync("tools/qa/licenses-server.tsv", "utf8").trimEnd().split(/\r?\n/);
  expect(header).toBe("caminho\tversao\tlicenca_no_lock\topcional");
  expect(rows.sort()).toEqual(expected.sort());
});
