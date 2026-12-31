import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { unzipSync } from "fflate";
import { inputs, verifyFile } from "./licenca-fontes.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const project = resolve(here, "../..");
const guide = "tools/qa/guia-remontagem.md";
const origins = "tools/qa/licenca-origens.json";
const required = new Set([
  "package.json", "package-lock.json", "tsconfig.json", "index.html", "LICENSE",
  "vite.config.ts", "vite.press.ts", "src/layout/printable.json",
  "tests/workers/audio/encode.test.ts", "tests/workers/audio/sample.ts", "tests/fixtures/ensemble.json",
  "tools/qa/pdf_table.py", "tools/qa/pdf-reference.json", "tools/qa/requirements-pdf.txt",
  "tools/qa/pdf-fonts.ts", "tools/qa/tabela-pdf.br", "tools/qa/licenses.ts",
  ...["packages.json", "LGPL-3.0.txt", "firebase.txt", "fontkit.txt", "unicode.txt", "saxes-6.0.0.txt"]
    .map(name => "tools/qa/licenses/" + name),
  ...["inter/OFL.txt", "inter/Inter_400Regular.ttf", "lora/OFL.txt", "lora/Lora_400Regular.ttf",
    "lora/Lora_700Bold.ttf"].map(name => "tools/documentacao/fontes/" + name),
]);

export function selectEditorFile(path) {
  return required.has(path) ||
    /^src\/(?:[\w-]+\/)*[\w-]+(?:\.worker|\.d)?\.(?:ts|tsx|css|html)$/.test(path);
}

const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const git = (...args) => execFileSync("git", args, { cwd: project, maxBuffer: 32 * 1024 * 1024 });

// Ler apenas blobs da revisão indicada. Alterações locais, links e arquivos
// ignorados não entram na montagem, mesmo que existam na máquina do operador.
export function editorSource() {
  const revision = git("rev-parse", "--verify", "HEAD").toString().trim();
  const records = git("ls-tree", "-rz", revision).toString().split("\0").filter(Boolean);
  const selection = new Map();
  for (const row of records) {
    const [header, path] = row.split("\t");
    if (!path || !selectEditorFile(path)) continue;
    const [mode, kind, oid] = header.split(" ");
    if (mode !== "100644" || kind !== "blob" || row.split("\t").length !== 2)
      throw new Error("Entrada irregular na árvore do editor.");
    selection.set(path, oid);
  }
  for (const path of required) {
    if (!selection.has(path)) throw new Error("Arquivo obrigatório ausente em " + path);
  }
  const archive = git("archive", "--format=zip", revision, "--", ...selection.keys());
  const bytes = unzipSync(archive, { filter: entry => selection.has(entry.name) });
  const files = {};
  for (const [path, oid] of selection) {
    const file = Buffer.from(bytes[path]);
    const blob = createHash("sha1").update("blob " + file.length + "\0").update(file).digest("hex");
    if (blob !== oid) throw new Error("Arquivo diferente da revisão em " + path);
    files[path] = file;
  }
  return { revision, files };
}

function readRegular(root, name, max) {
  const path = join(root, name);
  const entry = lstatSync(path);
  if (!entry.isFile() || entry.size > max || realpathSync(path) !== path)
    throw new Error("Entrada irregular em " + name);
  return readFileSync(path);
}

function material(source) {
  const root = realpathSync(source);
  const files = new Map();
  for (const name of inputs("lamejs")) {
    const data = readRegular(root, name, 512 * 1024);
    verifyFile("lamejs", name, data);
    files.set("codec/" + name, data);
  }
  const { revision, files: editor } = editorSource();
  for (const [name, data] of Object.entries(editor)) files.set("editor/" + name, data);
  const record = git("show", revision + ":" + origins);
  if (!record.equals(readFileSync(join(project, origins))))
    throw new Error("Inventário de origens diferente da revisão.");
  const codec = JSON.parse(record.toString()).lamejs;
  files.set("LEIA-ME.md", git("show", revision + ":" + guide));
  files.set("ORIGEM.json", Buffer.from(JSON.stringify({ revision, codec }, null, 2) + "\n"));
  const sums = [...files.keys()].sort().map(name => sha(files.get(name)) + "  " + name + "\n").join("");
  files.set("SHA256SUMS", Buffer.from(sums));
  const report = {
    revision, editorFiles: Object.keys(editor).length, codecFiles: inputs("lamejs").length,
    codecRevision: codec.revision, manifestSha256: sha(files.get("SHA256SUMS")),
  };
  return { files, report };
}

export function prepare(source, destination) {
  const { files, report } = material(source);
  const target = resolve(destination);
  mkdirSync(target, { mode: 0o700 });
  try {
    for (const [name, data] of files) {
      const path = join(target, name);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, data, { flag: "wx" });
    }
    return report;
  } catch (error) {
    rmSync(target, { recursive: true, force: true });
    throw error;
  }
}

// Reconstruir a lista esperada a partir do Git e das origens fixadas.
// Um manifesto reescrito ao lado de uma cópia adulterada não basta.
export function verifyKit(directory) {
  const root = realpathSync(directory);
  const { files, report } = material(join(root, "codec"));
  const names = new Set(files.keys());
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory()) continue;
    if (!entry.isFile()) throw new Error("Tipo de arquivo inesperado.");
    const name = join(entry.parentPath, entry.name).slice(root.length + 1).replaceAll("\\", "/");
    if (!names.delete(name)) throw new Error("Arquivo inesperado na remontagem.");
    const expected = files.get(name);
    const data = readRegular(root, name, expected.length);
    if (!expected.equals(data)) throw new Error("Conteúdo divergente em " + name);
  }
  if (names.size) throw new Error("Arquivos ausentes na remontagem.");
  return report;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [action, path, output, ...extra] = process.argv.slice(2);
  if (action === "preparar" && path && output && !extra.length) {
    console.log(JSON.stringify(prepare(path, output)));
  } else if (action === "conferir" && path && !output) {
    console.log(JSON.stringify(verifyKit(path)));
  } else {
    throw new Error("Use preparar FONTES DESTINO_NOVO ou conferir DIRETÓRIO.");
  }
}
