import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";

type RecordOfPackage = { version: string; license: string; integrity: string };
const directory = "tools/qa/licenses";
const read = (path: string) => readFileSync(path, "utf8").trim();
const approved: Record<string, RecordOfPackage> = JSON.parse(read(join(directory, "packages.json")));
const includedFonts = [
  "tools/documentacao/fontes/inter/Inter_400Regular.ttf",
  "tools/documentacao/fontes/lora/Lora_400Regular.ttf",
  "tools/documentacao/fontes/lora/Lora_700Bold.ttf",
  "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  "node_modules/@fontsource/lora/files/lora-latin-700-normal.woff2",
  "node_modules/@fontsource/lora/files/lora-latin-400-italic.woff2",
];

export function verifyTerms(name: string, version: string, terms: string) {
  const entry = approved[name];
  if (!Object.hasOwn(approved, name) || !entry || entry.version !== version || entry.license !== terms) {
    throw new Error("Reveja a versão e a licença no inventário de " + name + ".");
  }
}

/** Vale também para módulos incorporados por workers e para instalações aninhadas. */
export function reviewModule(id: string) {
  const path = id.replaceAll("\\", "/").split(/[?#]/, 1)[0]!;
  const offset = path.indexOf("node_modules/");
  if (offset !== -1) {
    const packages = path.slice(offset + "node_modules/".length).split("/node_modules/");
    const name = packages.map(p => p.split("/").slice(0, p.startsWith("@") ? 2 : 1).join("/"))
      .join("/node_modules/");
    if (name === "@pdf-lib/fontkit")
      throw new Error("O analisador de fontes é exclusivo do desenvolvimento. Retire-o da distribuição.");
    if (!Object.hasOwn(approved, name)) throw new Error("Pacote sem licença no inventário: " + name);
  }
  if (/\.(?:otf|ttf|ttc|eot|woff2?|sf[23z]|midi?|mxl|musicxml|wav|ogg|opus|mp3|m4a|aac|aiff?|flac)$/i.test(path) &&
      !includedFonts.some(file => path === file || path.endsWith("/" + file))) {
    throw new Error("Ativo musical ou fonte sem autorização no inventário: " + path);
  }
}

const encoder = [
  "MP3 · O SolanoMusic usa LAME via @breezystack/lamejs, de Alex Zhukov e colaboradores.",
  "A biblioteca e o uso dela estão sujeitos à GNU LGPL versão 3. A LGPL e a GPL estão reproduzidas abaixo.",
  "Projeto LAME · https://lame.sourceforge.io/",
  "Código da versão 1.2.7 · https://github.com/gideonstele/lamejs/tree/1fb0ef5fa177413107e2e107d054a9b994e3f79c",
  "O pacote npm entra na compilação sem alterações locais de sua lógica. O empacotador reúne e compacta os módulos.",
  "É permitido modificar o codec e fazer engenharia reversa para depurar essas modificações.",
  "Para substituir a biblioteca, use as fontes da edição correspondente do SolanoMusic e execute npm ci --ignore-scripts.",
  "No código do codec, instale com pnpm install --frozen-lockfile e execute pnpm run build.",
  "Substitua node_modules/@breezystack/lamejs/dist/lamejs.js pelo módulo ES gerado, com a mesma interface.",
  "Na raiz do SolanoMusic execute npm run build e abra dist/index.html no navegador.",
  "Recomponha o programa somente com código em que confia. Não são necessárias credenciais para gerar o HTML local.",
].join("\n");

export function notices() {
  const lock = JSON.parse(read("package-lock.json")).packages as Record<string, RecordOfPackage>;
  const credits = [
    "SolanoMusic · " + JSON.parse(read("package.json")).version,
    encoder,
    read("LICENSE"),
    "Inventário conjunto do editor web, da impressão local e dos processadores em segundo plano",
  ];
  const texts = new Map<string, string[]>();
  function add(source: string, body: string) {
    if (!body.trim()) throw new Error("Texto de licença ausente em " + source);
    const labels = texts.get(body) ?? [];
    labels.push(source);
    texts.set(body, labels);
  }
  for (const [entry, recorded] of Object.entries(approved)) {
    const path = "node_modules/" + entry;
    const info = JSON.parse(read(join(path, "package.json")));
    const locked = lock[path];
    verifyTerms(entry, info.version, info.license);
    if (!locked || info.name !== entry.split("/node_modules/").at(-1) ||
        locked.version !== recorded.version || locked.license !== recorded.license ||
        !recorded.integrity || locked.integrity !== recorded.integrity) {
      throw new Error("O pacote diverge do inventário conferido: " + entry);
    }
    // Manter a conferência histórica da ferramenta de desenvolvimento.
    if (entry === "@pdf-lib/fontkit") continue;
    const label = info.name + "@" + info.version;
    credits.push(label + " · " + info.license);
    const files = readdirSync(path).filter(file =>
      /^(?:licen[cs]e|copying|notice|copyrightnotice)(?:\..+)?$/i.test(file)).sort();
    if (entry === "firebase" || entry.startsWith("@firebase/")) {
      add(label + " · Firebase JS SDK · Copyright 2017, 2019 Google LLC", read(join(directory, "firebase.txt")));
    } else if (entry === "saxes") {
      add(label, read(join(directory, "saxes-6.0.0.txt")));
    } else if (!files.some(file => /^licen[cs]e/i.test(file))) {
      throw new Error("Licença ausente para " + label);
    }
    for (const file of files) add(label + " / " + file, read(join(path, file)));
  }

  const music = "node_modules/vexflow/licenses";
  const extras = readdirSync(music).sort();
  if (!extras.includes("Bravura.txt")) throw new Error("Falta a licença da fonte Bravura.");
  for (const file of extras) add("VexFlow / " + file, read(join(music, file)));
  add("VexFlow / AUTHORS.md", read("node_modules/vexflow/AUTHORS.md"));
  for (const face of ["inter", "lora"]) {
    add("Fonte para PDF / " + face, read("tools/documentacao/fontes/" + face + "/OFL.txt"));
  }
  const zlib = read("node_modules/pako/lib/zlib/deflate.js").match(/\/\/ \(C\)[^\n]*(?:\r?\n\/\/[^\n]*)+/)?.[0];
  if (!zlib?.includes("This notice may not be removed")) throw new Error("Falta o aviso Zlib de pako.");
  add("pako / lib/zlib", zlib);
  add("LAME / @breezystack/lamejs", read(join(directory, "LGPL-3.0.txt")));

  const body = [...texts].map(([text, files]) => files.join("\n") + "\n\n" + text);
  return credits.join("\n\n") + "\n\n" + body.join("\n\n");
}

// Os avisos ficam disponíveis no arquivo portátil, sem carregar recursos ou abrir links externos.
const reader = `<template id="leitor-licencas">
<dialog aria-labelledby="titulo-licencas" style="box-sizing:border-box;padding:0;width:min(94vw,48rem);max-width:94vw;border-radius:1rem;border:1px solid #a6c4bd;background:#fff;color:#173832">
  <div style="display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:1rem">
    <h2 id="titulo-licencas" style="font:600 1.25rem/1.25 system-ui;margin:0">Licenças</h2>
    <button type="button" autofocus style="background:#00695e;color:#fff;padding:.6rem 1rem;border:0;border-radius:.5rem;min-height:44px;font:600 1rem system-ui">Fechar</button>
  </div>
  <pre tabindex="0" aria-label="Textos das licenças" role="region" style="box-sizing:border-box;white-space:pre-wrap;overflow-wrap:anywhere;overflow:auto;margin:0 1rem 1rem;max-height:60dvh;font:1rem/1.55 system-ui;user-select:text"></pre>
</dialog>
</template>
<script>
(() => {
  document.addEventListener("click", event => {
    const link = event.target instanceof Element && event.target.closest('a[href="#licencas"]');
    if (!link) return;
    event.preventDefault();
    const dialog = document.getElementById("leitor-licencas").content.firstElementChild.cloneNode(true);
    dialog.querySelector("pre").textContent = document.getElementById("licencas").textContent;
    dialog.addEventListener("keydown", event => event.stopPropagation());
    dialog.querySelector("button").addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => {
      dialog.remove();
      if (link.isConnected) link.focus({ preventScroll: true });
    }, { once: true });
    document.body.append(dialog);
    dialog.showModal();
  });
})();
</script>`;

export function attachNotices(html: string, interactive = true) {
  const index = html.lastIndexOf("</body>");
  if (index < 0) throw new Error("Não foi possível incorporar os avisos no HTML.");
  const text = notices().replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return html.slice(0, index) + '<pre id="licencas" hidden>' + text + "</pre>" +
    (interactive ? reader : "") + html.slice(index);
}

export function auditModules(): Plugin {
  return {
    name: "solano-inventario",
    apply: "build",
    enforce: "pre",
    transform(_code, id) {
      reviewModule(id);
    },
  };
}

export function licenseNotices(interactive = true): Plugin {
  return {
    name: "solano-licencas",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler: html => attachNotices(html, interactive),
    },
  };
}
