import { gzipSync } from "node:zlib";
import { CloudApi } from "../../src/web/cloud/client";
import { specimen, inspect } from "../../tools/qa/scale-project";
import { once } from "node:events";
import { type AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createScore } from "../../src/web/music";
import { configuration, createApi } from "../../src/api/http";
import { type Documents, Scores } from "../../src/api/scores";

const rows = new Map<string, unknown>();
const read = async (path: string) => rows.get(path);
const db: Documents = {
  read,
  async list(path) {
    return [...rows]
      .filter(([key]) => key.slice(0, key.lastIndexOf("/")) === path)
      .map(([, value]) => value);
  },
  async atomic(work) {
    const writes = new Map<string, unknown>();
    const result = await work({ read, write: (path, data) => writes.set(path, data) });
    writes.forEach((value, key) => rows.set(key, value));
    return result;
  },
};
const origin = "https://editor.example";
const api = createApi(new Scores(db), [origin], async (token) => {
  if (token === "expired") throw Object.assign(new Error(), { code: "auth/id-token-expired" });
  if (token === "iam") throw Object.assign(new Error("interno"), { code: "auth/insufficient-permission" });
  return { uid: token, firebase: { sign_in_provider: token === "anonymous" ? "anonymous" : "google.com" } };
});
let url: string;
beforeAll(async () => {
  api.listen(0, "127.0.0.1");
  await once(api, "listening");
  url = "http://127.0.0.1:" + (api.address() as AddressInfo).port;
});
afterAll(async () => {
  api.close();
  await once(api, "close");
});
async function call(token: string, path: string, data?: unknown) {
  const headers = { Origin: origin, Authorization: "Bearer " + token, "Content-Type": "application/json" };
  const method = data === undefined ? { method: "GET" } : { method: "POST", body: JSON.stringify(data) };
  const response = await fetch(url + "/scores" + path, { headers, ...method });
  return { code: response.status, body: await response.json(), headers: response.headers };
}

test("SM23 exige login Google e isola lista, título, revisões, restauração e conteúdo pelo UID autenticado", async () => {
  const project = createScore("Privada", "piano", 1);
  const path = "/" + project.score.id;
  const write = { base: 0, operationId: "primeira", project };
  for (const token of ["", "expired", "anonymous"]) expect((await call(token, "")).code).toBe(401);
  expect((await call("ana", path + "/revisions", { ...write, uid: "bia" })).code).toBe(400);
  expect((await call("ana", path + "/revisions", write)).code).toBe(200);
  expect((await call("bia", "")).body).toEqual({ scores: [] });
  for (const suffix of ["", "/revisions", "/revisions/1"]) {
    const denied = await call("bia", path + suffix);
    expect(denied.code).toBe(404);
    expect(JSON.stringify(denied.body)).not.toContain(project.score.title);
  }
  expect((await call("bia", path + "/restore", { operationId: "copiar", base: 0, from: 1 })).code).toBe(
    404,
  );
  const own = await call("ana", path);
  expect(own.body).toMatchObject({ revision: 1, project });
  expect(own.headers.get("cache-control")).toContain("no-store");
  expect(own.headers.get("access-control-allow-origin")).toBe(origin);
  expect((await call("ana", "")).body.scores[0]).toMatchObject({
    id: project.score.id,
    title: project.score.title,
    revision: 1,
  });
});

test("falha do serviço de autenticação não é confundida com sessão expirada", async () => {
  const failure = await call("iam", "");
  expect(failure.code).toBe(503);
  expect(JSON.stringify(failure.body)).not.toContain("interno");
});

test("SM24 deduplica pela operação sem reaplicar a uma base antiga e distingue conteúdo divergente", async () => {
  const project = createScore("Ensaio", "flute", 1);
  const endpoint = "/" + project.score.id + "/revisions";
  const request = { operationId: "op1", base: 0, project };
  const first = await call("alice", endpoint, request);
  expect(first.code).toBe(200);
  expect(first.body).toEqual({ revision: 1, updated: expect.any(Number) });
  expect((await call("alice", endpoint, { ...request, operationId: "op2" })).code).toBe(409);
  const newer = structuredClone(project);
  newer.score.title = "Nova versão";
  expect((await call("alice", endpoint, { ...request, project: newer })).code).toBe(409);
  expect(
    (await call("alice", endpoint, { operationId: "op3", base: 1, project: newer })).body.revision,
  ).toBe(2);
  expect((await call("alice", endpoint, request)).body).toEqual(first.body);
  expect(
    (await call("alice", endpoint)).body.revisions.map((x: { revision: number }) => x.revision),
  ).toEqual([2, 1]);
});

test("SM27 restauração cria uma nova revisão imutável e suporta reenvio", async () => {
  const project = createScore("Partitura", "clarinet", 1);
  const path = "/" + project.score.id;
  for (let i = 1; i <= 5; i++) {
    project.score.title = "Estudo " + i;
    expect(
      (await call("clara", path + "/revisions", { operationId: "op" + i, base: i - 1, project })).body
        .revision,
    ).toBe(i);
  }
  const restore = { operationId: "restaurar", base: 5, from: 2 };
  expect((await call("clara", path + "/restore", { ...restore, base: 4 })).code).toBe(409);
  for (let i = 0; i < 2; i++)
    expect((await call("clara", path + "/restore", restore)).body.revision).toBe(6);
  expect((await call("clara", path)).body.project.score.title).toBe("Estudo 2");
  expect((await call("clara", path + "/revisions/5")).body.project.score.title).toBe("Estudo 5");
  expect((await call("clara", path + "/revisions")).body.revisions).toHaveLength(6);
});

test("SM27 um bloco perdido não inutiliza o histórico ou a revisão anterior", async () => {
  const project = createScore("Lição", "flute", 1);
  const path = "/" + project.score.id;
  for (const base of [0, 1]) {
    const write = await call("eva", path + "/revisions", { base, operationId: "id" + base, project });
    expect(write.code).toBe(200);
  }
  const chunk = [...rows.keys()].find((key) =>
    key.endsWith("/s_" + project.score.id + "/revisions/2/solanoChunks/0"),
  )!;
  expect(rows.delete(chunk)).toBe(true);
  expect((await call("eva", path)).code).toBe(500);
  expect(
    (await call("eva", path + "/restore", { base: 2, from: 1, operationId: "recuperar" })).body.revision,
  ).toBe(3);
  expect((await call("eva", path)).body.project).toEqual(project);
});

test("SM24 valida o modelo, o identificador e o limite de 8 MiB antes de gravar", async () => {
  const p = createScore("Teste", "flute", 1);
  const endpoint = "/" + p.score.id + "/revisions";
  const req = { operationId: "op1", base: 0, project: p };
  expect((await call("dani", "/outro/revisions", req)).code).toBe(400);
  expect((await call("dani", endpoint, { ...req, base: -1 })).code).toBe(400);
  expect((await call("dani", endpoint, { ...req, operationId: "a/b" })).code).toBe(400);
  expect((await call("dani", endpoint, { ...req, project: { ...p, uid: "dani" } })).code).toBe(400);
  p.score.parts[0]!.measures[0]!.meter = [1, 2];
  expect((await call("dani", endpoint, req)).code).toBe(400);
  expect((await call("dani", endpoint, { ...req, project: "x".repeat(9 * 1024 * 1024) })).code).toBe(413);
  expect((await call("dani", "")).body.scores).toEqual([]);
});

test("a API só aceita preflight das origens cadastradas", async () => {
  const preflight = (Origin: string) => fetch(url + "/scores", { method: "OPTIONS", headers: { Origin } });
  expect((await preflight(origin)).status).toBe(204);
  expect((await preflight("https://outro.example")).status).toBe(403);
  expect((await preflight("null")).status).toBe(403);
});

test("recusa configuração incompleta e emuladores em produção", () => {
  const env = { GOOGLE_CLOUD_PROJECT: "demo-solano", ALLOWED_ORIGINS: origin };
  expect(() => configuration({})).toThrow();
  expect(() => configuration({ ...env, ALLOWED_ORIGINS: "*" })).toThrow();
  expect(() => configuration({ ...env, ALLOWED_ORIGINS: "http://public.example" })).toThrow();
  const emulators = {
    FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
    FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
  };
  expect(() => configuration({ ...env, ...emulators, NODE_ENV: "production" })).toThrow();
  expect(() => configuration({ ...env, ...emulators, K_SERVICE: "solanomusic" })).toThrow();
  expect(() => configuration({ ...env, FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099" })).toThrow();
  expect(() => configuration({ ...env, ...emulators, GOOGLE_CLOUD_PROJECT: "real-solano" })).toThrow();
  expect(configuration({ ...env, ...emulators }).host).toBe("127.0.0.1");
});

test("SM-58 envia obra de 60 mil eventos dentro da cota e relê a revisão exata",async()=>{
  const project=specimen("large");
  const api=new CloudApi(url,async()=>"titular-grande");
  const request={project,base:0,operationId:"controle-60mil"};
  const original=await inspect(project);
  const saved=await api.append(request);
  expect(saved.revision).toBe(1);
  const result=await api.read(project.score.id);
  expect(await inspect(result.project)).toEqual(original);
  expect((await api.append(request)).revision).toBe(1);
  expect((await call("outro-grande","/"+project.score.id)).code).toBe(404);
  api.dispose();
},60000);

test("SM-58 rejeita revisão expandida além do teto e corpo comprimido inválido",async()=>{
  const post=(data:Buffer,encoding:string)=>fetch(url+"/scores/controle/revisions",{
    method:"POST",headers:{Authorization:"Bearer titular-comprimido","Content-Type":"application/json",
      "Content-Encoding":encoding},body:new Uint8Array(data),
  });
  const excessive=gzipSync(Buffer.alloc(17*1024*1024,32));
  expect((await post(excessive,"gzip")).status).toBe(413);
  expect((await post(Buffer.from("incompleto"),"gzip")).status).toBe(400);
  expect((await post(Buffer.from("{}"),"outro")).status).toBe(415);
  expect((await call("titular-comprimido","/controle")).code).toBe(404);
});
