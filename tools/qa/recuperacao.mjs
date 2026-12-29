import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { copyFile, lstat, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const projectId = "demo-solano";
const root = fileURLToPath(new URL("../../", import.meta.url));
const host = "127.0.0.1";
const env = process.env;
const steps = new Set(["ambiente", "titulares", "exportacoes", "integridade", "isolamento", "reparo", "historico", "selecao", "transferencia", "replicas", "descarte", "ok"]);

async function run(folder, stage, offset) {
  const service = join(folder, stage);
  await mkdir(service, { mode: 0o700 });
  for (const file of ["firestore.rules", "firestore.indexes.json"]) {
    await copyFile(join(root, file), join(service, file));
  }
  const config = {
    firestore: { rules: "firestore.rules", indexes: "firestore.indexes.json" },
    emulators: {
      auth: { host, port: offset + 9099 },
      firestore: { host, port: offset + 8080, websocketPort: offset + 9150 },
      hub: { host, port: offset + 4400 },
      logging: { host, port: offset + 4500 },
      ui: { enabled: false },
      singleProjectMode: true,
    },
  };
  await writeFile(join(service, "firebase.json"), JSON.stringify(config), { flag: "wx" });

  // Lista explícita de variáveis. Cada instância recebe uma pasta pessoal nova,
  // sem configurações Firebase, autorizações da sessão ou credenciais do usuário.
  const local = {
    PATH: env.PATH,
    ...(env.JAVA_HOME ? { JAVA_HOME: env.JAVA_HOME } : {}),
    HOME: service,
    XDG_CONFIG_HOME: service,
    XDG_CACHE_HOME: service,
    TMPDIR: tmpdir(),
    CI: "true",
    NO_UPDATE_NOTIFIER: "1",
    FIREBASE_CLI_DISABLE_USAGE: "true",
    FIREBASE_EMULATORS_PATH: join(homedir(), ".cache", "firebase", "emulators"),
    GCLOUD_PROJECT: projectId,
    GOOGLE_CLOUD_PROJECT: projectId,
    SOLANO_RECOVERY_ROOT: root,
    SOLANO_RECOVERY_STAGE: stage,
    SOLANO_RECOVERY_DIR: folder,
  };
  // O controlador fixa duas referências entre as etapas e as entrega ao
  // destino por outro canal. Nenhum identificador de conta cruza esse limite.
  if (stage === "target") {
    for (const slot of ["A", "B"]) {
      const manifest = await readFile(join(folder, slot + ".manifest.json"));
      local["SOLANO_REFERENCE_" + slot] = createHash("sha256").update(manifest).digest("hex");
    }
  }
  const command = 'cd "$SOLANO_RECOVERY_ROOT" && node node_modules/vitest/vitest.mjs run tests/api/recovery.emulator.test.ts';
  const result = spawnSync("firebase", [
    "emulators:exec", "--project", projectId, "--only", "auth,firestore", "--non-interactive", command,
  ], { cwd: service, env: local, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  const last = await readFile(join(folder, stage + ".check"), "utf8").catch(() => "");
  if (result.error?.code === "ENOENT") throw new Error("CLI do Firebase ausente no PATH.");
  if (result.status !== 0 || last !== "ok") {
    // O relatório só contém a etapa conhecida, sem imprimir logs de HTTP ou do provedor.
    const log = result.stdout + result.stderr;
    const check = steps.has(last) ? last
      : /address already in use|port.*taken|port.*not open/i.test(log) ? "porta ocupada"
      : /java.*not found|java.*required/i.test(log) ? "Java"
      : /download.*fail|unable to download/i.test(log) ? "instalação do emulador"
      : /vitest|test files/i.test(log) ? "inicialização da prova" : "inicialização dos emuladores";
    throw new Error("Etapa " + stage + " interrompida em " + check + ".");
  }
}

async function main() {
  if (process.argv.length !== 2 || env.K_SERVICE || env.NODE_ENV === "production" ||
      env.FIRESTORE_EMULATOR_HOST || env.FIREBASE_AUTH_EMULATOR_HOST ||
      [env.GCLOUD_PROJECT, env.GOOGLE_CLOUD_PROJECT].some(id => id && id !== projectId)) {
    throw new Error("Execute sem argumentos, fora de serviços e emuladores existentes, apenas em demo-solano.");
  }
  const temp = await mkdtemp(join(tmpdir(), "solano-recuperacao-"));
  try {
    const start = Date.now();
    await run(temp, "source", 10_000);
    console.log("SM-60 · Origem conferida. Duas revisões, pedidos repetidos, conflito e download privado.");
    console.log("SM-60 · Duas seleções esparsas e expiração das entregas conferidas.");
    const restore = Date.now();
    await run(temp, "target", 20_000);
    console.log("SM-60 · Destino conferido. Integridade, isolamento, falhas controladas, reparo e histórico r1 a r4.");
    console.log("SM-60 · Restauração esparsa, isolamento, reexportação e descarte conferidos.");
    console.log("SM-60 · Origem em %d ms e destino em %d ms, incluindo emuladores.", restore - start, Date.now() - restore);
  } finally {
    await rm(temp, { recursive: true, force: true });
    const absent = await lstat(temp).then(() => false, error => error.code === "ENOENT");
    if (!absent) throw new Error("Etapa target interrompida em limpeza.");
  }
  console.log("SM-60 · Diretório temporário removido.");
}

main().catch(error => {
  const known = /^(?:Etapa (?:source|target) interrompida em |CLI do Firebase ausente|Execute sem argumentos)/;
  console.error(known.test(error.message) ? error.message : "Falha no preparo do ensaio de recuperação.");
  process.exitCode = 1;
});
