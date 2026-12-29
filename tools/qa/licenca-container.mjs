// Recebido pela entrada padrão de Node apenas no contêiner de ensaio.
import { cpSync, readFileSync, symlinkSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { execFileSync } from "node:child_process";

const id = process.argv[2];
const home = "/tmp/biblioteca";
let stage = "isolamento";
try {
  if (!["lamejs", "fontkit", "unicode"].includes(id) || process.getuid() !== 1000 ||
      Object.values(networkInterfaces()).flat().some(net => !net.internal) ||
      Object.keys(process.env).some(key => /TOKEN|CREDENTIAL|PASSWORD|SECRET|_KEY$/.test(key))) {
    throw new Error();
  }
  stage = "manifestos";
  const lock = id === "lamejs" ? "pnpm-lock.yaml" : "yarn.lock";
  for (const file of ["package.json", lock]) {
    const installed = readFileSync("/opt/origem/" + file);
    if (!installed.equals(readFileSync("/fontes/" + file))) throw new Error();
  }
  cpSync("/fontes", home, { recursive: true });
  symlinkSync("/opt/origem/node_modules", home + "/node_modules", "dir");

  function node(script, args, extra = {}) {
    execFileSync(process.execPath, ["/opt/origem/node_modules/" + script, ...args], {
      cwd: home, timeout: 60_000, killSignal: "SIGKILL", stdio: "ignore",
      env: {
        PATH: "/opt/origem/node_modules/.bin:/usr/local/bin:/usr/bin:/bin",
        HOME: "/tmp", TMPDIR: "/tmp", TZ: "UTC", LANG: "C.UTF-8", BABEL_DISABLE_CACHE: "1", ...extra,
      },
    });
  }
  if (id === "lamejs") {
    stage = "vite";
    node("vite/bin/vite.js", ["build"]);
  } else if (id === "unicode") {
    stage = "gerador-unicode";
    node("@babel/node/bin/babel-node.js", ["src/generate.js"]);
    stage = "babel-unicode";
    node("@babel/cli/bin/babel.js", ["src/index.js", "--out-dir", "es"], { MODULE_TYPE: "es6" });
  } else {
    for (const generator of ["generate-data", "gen-use", "gen-indic"]) {
      stage = generator;
      node("@babel/node/bin/babel-node.js", ["src/opentype/shapers/" + generator + ".js"],
        { MODULE_TYPE: "commonjs" });
    }
    stage = "rollup";
    node("rollup/dist/bin/rollup", ["-c", "rollup.config.js", "-o", "dist/fontkit.es.js"],
      { MODULE_TYPE: "esm", UGLIFY: "false" });
  }
  stage = "modulo";
  // Nenhum módulo de saída é importado. O processo de comparação recebe somente bytes.
  if (id === "unicode") {
    // Como no Makefile.js, os dois JSON são copiados sem transformação.
    const outputs = {};
    for (const name of ["data.json", "trie.json", "index.js"]) {
      const folder = name === "index.js" ? "/es/" : "/src/";
      outputs["es/" + name] = readFileSync(home + folder + name).toString("base64");
    }
    process.stdout.write(JSON.stringify(outputs));
  } else {
    process.stdout.write(readFileSync(home + "/dist/" + (id === "lamejs" ? "lamejs.js" : "fontkit.es.js")));
  }
} catch {
  console.error("SM61-ETAPA " + stage);
  process.exitCode = 1;
}
