import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  chmodSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const project = resolve(here, "../..");
const json = path => JSON.parse(readFileSync(path, "utf8"));
const origins = json(join(here, "licenca-origens.json"));
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const maxSource = 512 * 1024;

function origin(id) {
  if (!["fontkit", "lamejs", "unicode"].includes(id)) throw new Error("Escolha lamejs, fontkit ou unicode.");
  const spec = origins[id];
  if (!/^(?:gideonstele\/lamejs|Hopding\/fontkit|Hopding\/unicode-properties)$/.test(spec.repository) ||
      !/^[a-f0-9]{40}$/.test(spec.revision)) throw new Error("Origem sem revisão fixada.");
  return spec;
}

export function inputs(id) {
  return Object.keys(origin(id).inputs);
}

function allowed(spec, file) {
  const valid = /^(?:src\/[\w/-]+\.(?:js|machine)|LICENSE|type\.d\.ts|package\.json|yarn\.lock|pnpm-lock\.yaml|babel\.config\.js|rollup\.config\.js|vite\.config\.ts)$/;
  return Object.hasOwn(spec.inputs, file) && valid.test(file) && !/test|demo|fixture|example/i.test(file);
}

export function verifyFile(id, file, bytes) {
  const spec = origin(id);
  if (!allowed(spec, file)) throw new Error("Arquivo fora da seleção de software.");
  if (!bytes.length || bytes.length > maxSource) throw new Error("Tamanho inválido em " + file);
  // Mesmo formato de objeto usado pelo Git para identificar o conteúdo exato do arquivo.
  const oid = createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex");
  if (oid !== spec.inputs[file]) throw new Error("Conteúdo diferente do commit em " + file);
  if (file === "package.json") {
    const metadata = JSON.parse(Buffer.from(bytes).toString("utf8"));
    if (metadata.name !== spec.package || metadata.version !== spec.sourceVersion || metadata.module !== spec.entry) {
      throw new Error("O manifesto público não corresponde ao registro de origem.");
    }
  }
}

// Esta dependência é indireta. Os objetos de referência vêm da coleta dos
// módulos efetivamente incluídos no fontkit, sem executar os arquivos gerados.
function inspectUnicode(spec, candidate) {
  const snapshot = json(join(project, "docs/qa/medicoes/origem-52549126472/fontkit-auditoria.json"));
  const matches = snapshot.inventory.packages.filter(p => p.name === spec.package && p.version === spec.version);
  const names = ["es/data.json", "es/index.js", "es/trie.json"];
  if (matches.length !== 1 || names.some(key => !/^[0-9a-f]{40}$/.test(matches[0].blobs[key])))
    throw new Error("Inventário de Unicode incompleto.");
  const data = candidate === undefined ? null : JSON.parse(candidate.toString("utf8"));
  if (candidate !== undefined && (!data || Object.keys(data).length !== names.length ||
      names.some(key => !Object.hasOwn(data, key)))) throw new Error("Saídas de Unicode incorretas.");
  const files = names.map(file => {
    const expected = matches[0].blobs[file];
    if (!data) return {file, expected, equal: false};
    const value = data[file];
    if (typeof value !== "string" || !value.length || value.length > maxSource)
      throw new Error("Tamanho inválido em Unicode.");
    const bytes = Buffer.from(value, "base64");
    if (bytes.toString("base64") !== value) throw new Error("Codificação inválida em Unicode.");
    const actual = createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex");
    return {file, expected, actual, size: bytes.length, sha256: digest(bytes), equal: expected === actual};
  });
  const differences = data ? files.filter(row => !row.equal).map(row => row.file) : ["sem-resultado"];
  return {package: spec.package, version: spec.version, revision: spec.revision, files, differences,
    ok: !differences.length};
}

/** Compara somente dados. A igualdade isolada de duas cópias não prova que houve compilação. */
export function inspect(id, candidate) {
  const spec = origin(id);
  if (id === "unicode") return inspectUnicode(spec, candidate);
  const path = "node_modules/" + spec.package;
  const root = id === "fontkit" ? join(here, "historico") : project;
  const locked = json(join(root, "package-lock.json")).packages[path];
  const checked = json(join(here, id === "fontkit" ? "historico/inventario.json" : "licenses/packages.json"))[spec.package];
  const installed = json(join(root, path, "package.json"));
  if (!locked || !checked || installed.name !== spec.package || installed.module !== spec.entry ||
      installed.version !== spec.version || locked.version !== spec.version ||
      locked.integrity !== checked.integrity || checked.version !== spec.version) {
    throw new Error("Dependência instalada ou declarada fora da revisão conferida.");
  }
  const bytes = readFileSync(join(root, path, spec.entry));
  if (!bytes.length) throw new Error("Módulo instalado vazio.");
  const equal = candidate !== undefined && bytes.equals(candidate);
  const differences = [];
  if (spec.sourceVersion !== spec.version) differences.push("versao-divergente");
  if (!candidate) differences.push("sem-resultado");
  else if (!equal) differences.push("bytes-divergentes");
  return {
    library: id, package: spec.package, version: installed.version, sourceVersion: spec.sourceVersion,
    revision: spec.revision, module: spec.entry, inputs: inputs(id).length,
    expectedSha256: digest(bytes), size: bytes.length,
    candidateSha256: candidate ? digest(candidate) : null, candidateSize: candidate?.length ?? null,
    equal, differences, ok: !differences.length,
  };
}

function recoveryDelay(retryAfter, attempt) {
  const backoff = 1000 * 2 ** (attempt - 1);
  if (!retryAfter) return backoff;
  const delay = /^\d+$/.test(retryAfter) ? Number(retryAfter) * 1000 : Date.parse(retryAfter) - Date.now();
  if (Number.isNaN(delay)) return backoff;
  return Math.max(backoff, delay);
}

function timedOut(error, signal) {
  return error?.name === "TimeoutError" ||
    (error?.name === "AbortError" && signal.reason?.name === "TimeoutError") ||
    ["ETIMEDOUT", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT"]
      .includes(error?.cause?.code ?? error?.code);
}

export async function fetchFile(id, file, pause = ms => new Promise(done => setTimeout(done, ms))) {
  const spec = origin(id);
  if (!allowed(spec, file) || !/^[a-f0-9]{40}$/.test(spec.inputs[file]))
    throw new Error("Arquivo fora da seleção de software.");
  const raw = "https://raw.githubusercontent.com/" + spec.repository + "/" + spec.revision + "/" + file;
  const blob = "https://api.github.com/repos/" + spec.repository + "/git/blobs/" + spec.inputs[file];
  let alternate = false;
  for (let attempt = 1; attempt <= 5; attempt++) {
    const signal = AbortSignal.timeout(25_000);
    let status, retryAfter, bytes;
    try {
      const response = await fetch(alternate ? blob : raw, {
        credentials: "omit", redirect: "error", signal,
        ...(alternate ? { headers: { Accept: "application/vnd.github.raw+json" } } : {}),
      });
      if (response.ok) {
        const chunks = [];
        let size = 0;
        for await (const part of response.body) {
          size += part.length;
          if (size > maxSource) throw new Error("Fonte excedeu o tamanho aceito em " + file);
          chunks.push(part);
        }
        bytes = Buffer.concat(chunks);
      } else {
        status = response.status;
        retryAfter = response.headers.get("Retry-After");
        await response.body?.cancel();
      }
    } catch (error) {
      if (!timedOut(error, signal)) throw error;
    }
    if (bytes) {
      // O mesmo limite e o mesmo objeto Git para as duas rotas. Conteúdo
      // incorreto nunca provoca nova tentativa nem mudança de origem.
      verifyFile(id, file, bytes);
      return bytes;
    }
    const reason = status ? "HTTP " + status : "tempo esgotado";
    const transient = !status || status === 429 || (status >= 500 && status < 600);
    const wait = recoveryDelay(retryAfter, attempt);
    if (!transient || attempt === 5 || wait > 30_000)
      throw new Error("Fonte indisponível para " + file + " (" + reason + ").");
    // Um limite de frequência nunca é motivo para trocar de rota. Em caso
    // de 5xx ou timeout persistente, pedir os bytes do mesmo objeto público.
    if (attempt >= 3 && status !== 429) alternate = true;
    await pause(wait);
  }
}

function save(dir, file, bytes) {
  const path = join(dir, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, bytes, { flag: "wx", mode: 0o644 });
}

// O contexto de instalação contém apenas o manifesto e o lock originais, sem código do projeto.
async function collect(id, base) {
  const spec = origin(id);
  const entries = inputs(id);
  mkdirSync(base, { mode: 0o700 });
  for (let index = 0; index < entries.length; index += 4) {
    const batch = entries.slice(index, index + 4);
    const results = await Promise.all(batch.map(file => fetchFile(id, file)));
    for (const [i, file] of batch.entries()) save(join(base, "fontes"), file, results[i]);
  }
  for (const file of ["package.json", spec.lock]) {
    const bytes = readFileSync(join(base, "fontes", file));
    verifyFile(id, file, bytes);
    save(join(base, "deps"), file === spec.lock ? "versoes" : file, bytes);
  }
  return { library: id, revision: spec.revision, checked: entries.length };
}

export function buildArgs(id, work, image, ci) {
  origin(id);
  if (ci !== true || !/^sha256:[0-9a-f]{64}$/.test(image) ||
      !isAbsolute(work) || /[,\r\n]/.test(work) || resolve(work) !== work ||
      work === "/" || work === project || work.startsWith(project + sep)) {
    throw new Error("Exige CI, diretório externo temporário e ID de imagem local.");
  }
  return [
    "run", "--rm", "--pull=never", "--network=none", "--read-only", "--cap-drop=ALL",
    "--security-opt=no-new-privileges", "--user=1000:1000", "--pids-limit=192",
    "--memory=2g", "--cpus=2", "--tmpfs=/tmp:rw,nosuid,nodev,exec,size=512m,mode=1777",
    "--mount=type=bind,src=" + work + ",dst=/fontes,readonly",
    "--workdir=/tmp", "--entrypoint=/usr/local/bin/node", "-i", image, "--input-type=module", "-", id,
  ];
}

// O adaptador de prova só pode receber os mesmos bytes da versão instalada.
export function saveEncoder(result, output) {
  if (!inspect("lamejs", result).ok) throw new Error("Módulo recomposto divergente.");
  writeFileSync(output, result, { flag: "wx", mode: 0o600 });
}

function compile(id, source, image, output) {
  if (output && id !== "lamejs") throw new Error("Somente o codificador admite saída de prova.");
  const ci = process.env.CI === "true" && process.env.GITHUB_ACTIONS === "true";
  if (!ci) throw new Error("Compilação permitida apenas no ensaio do CI.");
  inspect(id);
  const base = realpathSync(source);
  const temp = mkdtempSync(join(tmpdir(), "solano-recompor-"));
  try {
    const tree = join(temp, "fontes");
    for (const file of inputs(id)) {
      const path = join(base, file);
      if (!allowed(origin(id), file) || realpathSync(path) !== path ||
          !lstatSync(path).isFile() || lstatSync(path).size > maxSource) {
        throw new Error("Entrada ausente ou irregular em " + file);
      }
      const bytes = readFileSync(path);
      verifyFile(id, file, bytes);
      save(tree, file, bytes);
    }
    const args = buildArgs(id, tree, image, ci);
    chmodSync(tree, 0o755);
    const program = readFileSync(join(here, "licenca-container.mjs"));
    let result;
    try {
      result = execFileSync("docker", args, {
        cwd: temp, env: { PATH: "/usr/local/bin:/usr/bin:/bin", HOME: temp },
        input: program, stdio: ["pipe", "pipe", "pipe"], timeout: 300_000, maxBuffer: 12 * 1024 * 1024,
      });
    } catch (error) {
      const stage = String(error.stderr ?? "").match(/SM61-ETAPA ([a-z-]{2,30})/)?.[1] ?? "docker";
      throw new Error("Falha no ambiente de compilação na etapa " + stage + ".");
    }
    const report = { ...inspect(id, result), image, isolated: true };
    if (output && report.ok) saveEncoder(result, output);
    return report;
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , command, id, dir, image, output] = process.argv;
  try {
    let report;
    if (command === "coletar" && dir && !image) report = await collect(id, resolve(dir));
    else if (command === "instalado" && !dir) report = inspect(id);
    else if (command === "compilar" && dir && image) {
      report = compile(id, dir, image, output);
      if (!report.ok) process.exitCode = 2;
    } else {
      throw new Error("Use instalado PACOTE, coletar PACOTE DIRETÓRIO ou compilar PACOTE FONTES IMAGEM.");
    }
    console.log(JSON.stringify(report));
  } catch (error) {
    const message = error.code ? "Entrada local indisponível (" + error.code + ")." : error.message;
    console.log(JSON.stringify({ library: id, ok: false, error: message }));
    process.exitCode = 1;
  }
}
