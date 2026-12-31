import { expect, test, vi } from "vitest";
import { checkSettings, checkStaging } from "./homologacao";

const env = {
  VITE_API_URL: "https://api.example.test",
  VITE_FIREBASE_APP_ID: "1:1234:web:abc",
  VITE_FIREBASE_API_KEY: "controle",
  VITE_FIREBASE_AUTH_DOMAIN: "editor.example.test",
  VITE_FIREBASE_PROJECT_ID: "solano-teste",
  VITE_GOOGLE_DRIVE_CLIENT_ID: "1234-web.apps.googleusercontent.com",
  VITE_GOOGLE_PICKER_API_KEY: "controle",
  VITE_GOOGLE_PICKER_APP_ID: "1234",
  GOOGLE_CLOUD_PROJECT: "solano-teste",
  ALLOWED_ORIGINS: "https://editor.example.test",
  SOLANO_EDITOR_ORIGIN: "https://editor.example.test",
};

test("SM-22/29 · nenhuma consulta sem configuração válida ou autorização explícita", async () => {
  const request = vi.fn<typeof fetch>();
  expect(checkSettings({})).toContain("Ausente GOOGLE_CLOUD_PROJECT");
  expect(await checkStaging(env)).toEqual([]);
  for (const change of [
    { GOOGLE_CLOUD_PROJECT: "outro" }, { FIRESTORE_EMULATOR_HOST: "localhost:8080" },
    { VITE_GOOGLE_PICKER_APP_ID: "999" }, { ALLOWED_ORIGINS: "*" },
    { VITE_API_URL: "https://SENTINELA_NAO_EXIBIR@api.example.test" }, { VITE_API_URL: "https://127.0.0.1" },
    { VITE_PRIVATE_KEY: "SENTINELA_NAO_EXIBIR" }, { VITE_GOOGLE_DRIVE_CLIENT_ID: "SENTINELA_NAO_EXIBIR" },
  ]) {
    const issues = await checkStaging({...env, ...change}, request);
    expect(issues.length).toBeGreaterThan(0);
    expect(JSON.stringify(issues)).not.toContain("SENTINELA_NAO_EXIBIR");
  }
  expect(request).not.toHaveBeenCalled();
});

test("SM-60 · API de homologação exige HTTPS, CORS exato e recusa biblioteca anônima", async () => {
  const request = vi.fn<typeof fetch>(async (url, init) => {
    expect(init?.credentials).toBe("omit");
    expect(init?.redirect).toBe("error");
    const input = new Headers(init?.headers);
    expect(input.has("Authorization")).toBe(false);
    if (input.get("Origin") !== env.SOLANO_EDITOR_ORIGIN) return new Response(null, {status:403});
    return new Response(null, {
      status:init?.method === "OPTIONS" ? 204 : String(url).endsWith("/scores") ? 401 : 200,
      headers:{
        "Access-Control-Allow-Origin":env.SOLANO_EDITOR_ORIGIN,
        "Access-Control-Allow-Headers":"Content-Type, Authorization",
        "Access-Control-Allow-Methods":"GET, POST",
      },
    });
  });
  expect(await checkStaging(env, request)).toEqual([]);
  expect(request).toHaveBeenCalledTimes(4);
  const wrong = await checkStaging(env, async () => new Response(null, {status:200,
    headers:{"Access-Control-Allow-Origin":"*"}}));
  expect(wrong).toHaveLength(4);
  const failures = await checkStaging(env, async () => { throw new Error("SENTINELA_NAO_EXIBIR"); });
  expect(failures).toHaveLength(4);
  expect(JSON.stringify(failures)).not.toContain("SENTINELA_NAO_EXIBIR");
});
