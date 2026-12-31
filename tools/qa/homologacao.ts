import { pathToFileURL } from "node:url";
import { configuration } from "../../src/api/http";
import { configFrom } from "../../src/web/cloud/client";

// Ler o ambiente injetado sem copiar valores, cabeçalhos ou mensagens do provedor para os logs.
const required = [
  "VITE_FIREBASE_API_KEY", "VITE_FIREBASE_AUTH_DOMAIN", "VITE_FIREBASE_APP_ID",
  "VITE_FIREBASE_PROJECT_ID", "VITE_API_URL", "VITE_GOOGLE_DRIVE_CLIENT_ID",
  "VITE_GOOGLE_PICKER_API_KEY", "VITE_GOOGLE_PICKER_APP_ID", "GOOGLE_CLOUD_PROJECT",
  "ALLOWED_ORIGINS", "SOLANO_EDITOR_ORIGIN",
];

function httpsOrigin(value: string) {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && value === u.origin &&
      !["localhost", "[::1]", "0.0.0.0"].includes(u.hostname) && !u.hostname.startsWith("127.");
  } catch { return false; }
}

export function checkSettings(env: NodeJS.ProcessEnv) {
  const issues = required.filter(k => !env[k]?.trim()).map(k => "Ausente " + k);
  if (Object.keys(env).some(k => k.startsWith("VITE_") && env[k] && /SECRET|PRIVATE|TOKEN|PASSWORD|CREDENTIAL/i.test(k)))
    issues.push("Remova dados sigilosos das variáveis públicas VITE_.");
  if (env.FIRESTORE_EMULATOR_HOST || env.FIREBASE_AUTH_EMULATOR_HOST || env.VITE_FIREBASE_AUTH_EMULATOR_HOST)
    issues.push("Remova os endereços de emuladores.");
  if (issues.length) return issues;
  const web = configFrom(env);
  if (!web) return ["Configuração Web recusada pelo editor."];
  const origin = env.SOLANO_EDITOR_ORIGIN!;
  if (!httpsOrigin(origin) || !httpsOrigin("https://" + web.firebase.authDomain) ||
      !httpsOrigin(new URL(web.url).origin)) issues.push("Confirme os domínios HTTPS do editor, login e API.");
  if (web.firebase.projectId.startsWith("demo-") || env.GOOGLE_CLOUD_PROJECT !== web.firebase.projectId ||
      (env.GCLOUD_PROJECT && env.GCLOUD_PROJECT !== web.firebase.projectId))
    issues.push("O projeto Firebase deve coincidir com o projeto de homologação da API.");
  if (!/^\d+$/.test(web.picker.appId) || !web.firebase.appId.startsWith("1:" + web.picker.appId + ":web:"))
    issues.push("Confira o número do projeto Web e do Picker.");
  if (!/^\d+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(web.driveId))
    issues.push("Confira o ID do cliente OAuth Web.");
  try {
    const server = configuration(env);
    if (!server.origins.includes(origin) || !server.origins.every(httpsOrigin))
      issues.push("ALLOWED_ORIGINS deve conter a origem do editor e apenas origens HTTPS.");
  } catch { issues.push("Configuração recusada pela API."); }
  return issues;
}

export async function checkStaging(env: NodeJS.ProcessEnv, request?: typeof fetch) {
  const issues = checkSettings(env);
  if (issues.length || !request) return issues;
  const base = configFrom(env)!.url;
  const origin = env.SOLANO_EDITOR_ORIGIN!;
  const cases = [
    ["GET", "/healthz", origin, 200],
    ["GET", "/scores", origin, 401],
    ["OPTIONS", "/scores", origin, 204],
    ["OPTIONS", "/scores", "https://sem-acesso.invalid", 403],
  ] as const;
  for (const [method, path, from, expected] of cases) {
    const label = method + " " + path + " (" + expected + ")";
    try {
      const headers = new Headers({ Origin: from });
      if (method === "OPTIONS") {
        headers.set("Access-Control-Request-Method", "GET");
        headers.set("Access-Control-Request-Headers", "authorization,content-type");
      }
      const res = await request(base + path, {
        headers, method, redirect: "error", credentials: "omit", signal: AbortSignal.timeout(10000),
      });
      const allowed = res.headers.get("access-control-allow-origin");
      const fields = res.headers.get("access-control-allow-headers")?.toLowerCase().split(/\s*,\s*/) ?? [];
      const methods = res.headers.get("access-control-allow-methods")?.split(/\s*,\s*/) ?? [];
      if (res.status !== expected || allowed !== (expected === 403 ? null : origin) ||
          (expected === 204 && (!fields.includes("authorization") || !fields.includes("content-type") || !methods.includes("GET"))))
        issues.push("Resposta incompatível em " + label);
      await res.body?.cancel();
    } catch { issues.push("Falha na consulta " + label); }
  }
  return issues;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const online = process.argv[2] === "--consultar-api";
  if (process.argv.length !== (online ? 3 : 2)) {
    console.error("Use somente a opção --consultar-api ou nenhum argumento.");
    process.exitCode = 1;
  } else {
    const issues = await checkStaging(process.env, online ? fetch : undefined);
    console.log(JSON.stringify({ consultaSolicitada: online, pendencias: issues }, null, 2));
    if (issues.length) process.exitCode = 2;
  }
}
