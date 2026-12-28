import { fork } from "node:child_process";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";
import { test, expect, vi } from "vitest";
import { initializeApp, deleteApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { userPath } from "../../src/api/scores";
import { getAuth } from "firebase-admin/auth";
import { configuration } from "../../src/api/http";
import { firebaseApi } from "../../src/api/firebase";
import { readProject } from "../../src/core/archive";
import { CloudApi } from "../../src/web/cloud/client";
import { exportFromAccount } from "../../src/web/cloud/exports";
import { freezeExport } from "../../src/workers/export/frozen";
import { createScore } from "../../src/web/music";

async function account() {
  const id = randomUUID();
  const claims = { sub: id, email: id + "@example.com", email_verified: true };
  const response = await fetch(
    "http://" +
      process.env.FIREBASE_AUTH_EMULATOR_HOST +
      "/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=demo-solano",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requestUri: "http://localhost",
        returnSecureToken: true,
        postBody: new URLSearchParams({
          id_token: JSON.stringify(claims),
          providerId: "google.com",
        }).toString(),
      }),
    },
  );
  expect(response.status).toBe(200);
  return (await response.json()) as { idToken: string; localId: string };
}

test.runIf(process.env.FIRESTORE_EMULATOR_HOST && process.env.FIREBASE_AUTH_EMULATOR_HOST)(
  "SM23–27 Auth e Firestore locais, blocos, concorrência e restauração",
  async () => {
    const config = configuration({ ...process.env, ALLOWED_ORIGINS: "http://localhost:5173" });
    expect(config.host).toBe("127.0.0.1");
    const app = initializeApp({ projectId: config.projectId }, randomUUID());
    const api = firebaseApi(app, config.origins);
    api.listen(0, config.host);
    await once(api, "listening");
    try {
      const [a, b] = await Promise.all([account(), account()]);
      const project = createScore("Obra com letra", "voice", 1);
      const url = "http://127.0.0.1:" + (api.address() as AddressInfo).port + "/scores/" + project.score.id;
      const call = (user: typeof a, path = "", body?: object) =>
        fetch(url + path, {
          headers: { Authorization: "Bearer " + user.idToken, "Content-Type": "application/json" },
          ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
        });
      // Mais de 1 MiB sem ultrapassar o limite de texto por campo.
      for (let i = 0; i < 80; i++) {
        const m = createScore("", "voice", 1).score.parts[0]!.measures[0]!;
        m.voices[0]!.events = [
          {
            kind: "note",
            midi: 64,
            id: randomUUID(),
            start: [0, 1],
            duration: [1, 1],
            lyrics: Array(16).fill("a".repeat(1024)),
          },
        ];
        project.score.parts[0]!.measures.push(m);
      }
      expect(JSON.stringify(project).length).toBeGreaterThan(1024 * 1024);
      const op = { base: 0, operationId: "v1", project };
      const save = (data: object) => call(a, "/revisions", data);
      const written = await save(op);
      expect(written.status).toBe(200);
      expect((await written.json()).revision).toBe(1);
      expect((await (await call(a)).json()).project).toEqual(project);
      expect((await call(b)).status).toBe(404);
      expect((await call(b, "/revisions/1")).status).toBe(404);
      const next = createScore("Versão menor", "piano", 1);
      next.score.id = project.score.id;
      const pair = await Promise.all(
        ["x", "y"].map((operationId) => save({ operationId, project: next, base: 1 })),
      );
      expect(pair.map((r) => r.status).sort()).toEqual([200, 409]);
      expect((await (await save(op)).json()).revision).toBe(1);
      const restored = await call(a, "/restore", { base: 2, from: 1, operationId: "voltar" });
      expect((await restored.json()).revision).toBe(3);
      expect((await (await call(a)).json()).project).toEqual(project);
      expect((await (await call(a, "/revisions/2")).json()).project).toEqual(next);
      // SM-51 usa a revisão maior que 1 MiB e o mesmo isolamento por UID do histórico.
      const jobs = "http://127.0.0.1:" + (api.address() as AddressInfo).port;
      const auth = (user: typeof a) => ({ Authorization: "Bearer " + user.idToken, "Content-Type": "application/json" });
      const submitted = await fetch(jobs + "/exports", {
        method: "POST", headers: auth(a),
        body: JSON.stringify({ scoreId: project.score.id, revisionId: 1, operationId: "fila", format: "solano" }),
      });
      expect(submitted.status).toBe(202);
      const job = jobs + "/jobs/" + (await submitted.json()).jobId;
      expect((await fetch(job, { headers: auth(b) })).status).toBe(404);
      await expect.poll(async () => {
        const state = await fetch(job, { headers: auth(a) });
        return (await state.json()).status;
      }, { timeout: 12_000 }).toBe("ready");
      const download = await fetch(job + "/download", { headers: auth(a) });
      expect((await download.arrayBuffer()).byteLength).toBeGreaterThan(1024 * 1024);
      expect((await fetch(job + "/download", { headers: auth(b) })).status).toBe(404);
      const other = firebaseApi(app, config.origins);
      other.listen(0, config.host);
      await once(other, "listening");
      try {
        const base = "http://127.0.0.1:" + (other.address() as AddressInfo).port;
        const secondJob = base + new URL(job).pathname;
        const title = "/scores/" + project.score.id;
        const denied = await fetch(base + title + "/restore", {
          method: "POST", headers: auth(b),
          body: JSON.stringify({ from: 1, base: 0, operationId: "nao-restaurar" }),
        });
        expect(denied.status).toBe(404);
        expect(await denied.text()).not.toContain(project.score.title);
        expect((await fetch(base + title + "/revisions/1", { headers: auth(b) })).status).toBe(404);
        expect((await fetch(secondJob + "/download", { headers: auth(b) })).status).toBe(404);
        const own = await fetch(secondJob + "/download", { headers: auth(a) });
        expect((await own.arrayBuffer()).byteLength).toBeGreaterThan(1024 * 1024);
        const current = await fetch(base + title, { headers: auth(a) });
        expect((await current.json()).revision).toBe(3);
        // O cliente exporta a segunda revisão da conta, mesmo com a r3 vigente e a r0 no editor.
        const frozen = freezeExport(next, { format: "solano" }, 2);
        const exportAs = (user: typeof a) => exportFromAccount(
          new CloudApi(base, async () => user.idToken), frozen, new AbortController().signal, () => {},
        );
        const exported = await exportAs(a);
        expect(exported.revision).toBe(2);
        expect(await readProject(exported.bytes)).toEqual({ status: "ok", project: next });
        await expect(exportAs(b)).rejects.toMatchObject({ status: 404 });
      } finally {
        other.close();
        await once(other, "close");
      }
      const dbUrl =
        "http://" +
        process.env.FIRESTORE_EMULATOR_HOST +
        "/v1/projects/" +
        config.projectId +
        "/databases/(default)/documents";
      const path =
        "/solanoUsers/u_" + Buffer.from(a.localId).toString("base64url") + "/scores/s_" + project.score.id;
      const direct = await fetch(dbUrl + path, { headers: { Authorization: "Bearer " + a.idToken } });
      expect(direct.status).toBe(403);
      await getAuth(app).updateUser(a.localId, { disabled: true });
      expect((await call(a)).status).toBe(401);
      expect((await fetch(job, { headers: auth(a) })).status).toBe(401);
    } finally {
      api.close();
      await once(api, "close");
      await deleteApp(app);
    }
  },
  60000,
);

test.runIf(process.env.FIRESTORE_EMULATOR_HOST && process.env.FIREBASE_AUTH_EMULATOR_HOST)(
  "lixeira da conta no emulador elimina subcoleções e conserva a outra conta",
  async () => {
    const config = configuration({ ...process.env, ALLOWED_ORIGINS: "http://localhost:5173" });
    expect(config.host).toBe("127.0.0.1");
    const app = initializeApp({ projectId: config.projectId }, randomUUID());
    const api = firebaseApi(app, config.origins);
    api.listen(0, config.host);
    await once(api, "listening");
    try {
      const [a, b] = await Promise.all([account(), account()]);
      const origin = "http://127.0.0.1:" + (api.address() as AddressInfo).port;
      const project = createScore("Controle de descarte", "flute", 1);
      const path = "/scores/" + project.score.id;
      const call = async (who: typeof a, url: string, payload?: object) => {
        const result = await fetch(origin + url, {
          headers: { Authorization: "Bearer " + who.idToken, "Content-Type": "application/json" },
          ...(payload ? { method: "POST", body: JSON.stringify(payload) } : {}),
        });
        return { status: result.status, body: await result.json() };
      };
      for (const who of [a, b]) {
        expect((await call(who, path + "/revisions", { project, base: 0, operationId: "r1" })).status).toBe(200);
      }
      const root = getFirestore(app).doc(userPath(a.localId) + "/scores/s_" + project.score.id);
      const chunk = root.collection("revisions").doc("1").collection("solanoChunks").doc("0");
      expect((await chunk.get()).exists).toBe(true);
      const moved = await call(a, path + "/trash", { base: 1, operationId: "lixeira" });
      expect(moved.status).toBe(200);
      expect((await call(a, path + "/revisions/1")).status).toBe(404);
      const purge = { base: 1, trashId: moved.body.trashId, confirm: "EXCLUIR" };
      expect((await call(b, path + "/discard", purge)).status).not.toBe(200);
      expect((await call(a, path + "/discard", purge)).status).toBe(200);
      expect((await root.get()).exists).toBe(false);
      expect((await chunk.get()).exists).toBe(false);
      expect((await root.collection("operations").get()).empty).toBe(true);
      expect((await call(b, path)).body).toMatchObject({ revision: 1, project });

      expect((await call(a, path + "/revisions", { project, base: 0, operationId: "nova" })).status).toBe(200);
      expect((await chunk.get()).exists).toBe(true);
      const close = await call(a, "/account/close", { confirm: "ENCERRAR" });
      expect(close.status).toBe(200);
      expect((await root.get()).exists).toBe(false);
      expect((await chunk.get()).exists).toBe(false);
      expect((await call(a, path)).status).toBe(401);
      await expect(getAuth(app).getUser(a.localId)).rejects.toMatchObject({ code: "auth/user-not-found" });
      expect((await call(b, path)).body).toMatchObject({ revision: 1, project });
    } finally {
      const closed = once(api, "close");
      api.close();
      api.closeAllConnections();
      await closed;
      await deleteApp(app);
    }
  },
  45000,
);

test.runIf(process.env.FIRESTORE_EMULATOR_HOST && process.env.FIREBASE_AUTH_EMULATOR_HOST)(
  "SM-60 · ao iniciar, a API recolhe a conta inativa e retoma a fila órfã sem consultas HTTP",
  async () => {
    const config = configuration({ ...process.env, ALLOWED_ORIGINS: "http://localhost:5173" });
    const app = initializeApp({ projectId: config.projectId }, randomUUID());
    const db = getFirestore(app);
    const a = await account(), b = await account();
    const project = createScore("Controle de reinício", "flute", 1);
    const headers = { Authorization: "Bearer " + a.idToken, "Content-Type": "application/json" };
    const server = () => firebaseApi(app, config.origins);
    const base = (api: ReturnType<typeof server>) => "http://127.0.0.1:" + (api.address() as AddressInfo).port;
    async function close(api: ReturnType<typeof server>) {
      if (!api.listening) return;
      const closed = once(api, "close");
      api.close();
      api.closeAllConnections();
      await closed;
    }
    const first = server(), second = server();
    try {
      first.listen(0, config.host);
      await once(first, "listening");
      const response = await fetch(base(first) + "/scores/" + project.score.id + "/revisions", {
        method: "POST", headers, body: JSON.stringify({ base: 0, operationId: "v1", project }),
      });
      expect(response.status).toBe(200);
      await close(first);

      // Estado no formato anterior. Um servidor foi interrompido entre a
      // aquisição da tarefa e a publicação. A outra conta não voltará a entrar.
      const now = Date.now(), abandoned = randomUUID(), expired = randomUUID();
      const row = {
        request: JSON.stringify({ scoreId: project.score.id, revisionId: 1, operationId: "recuperar",
          format: "solano", parts: [], options: {} }),
        jobId: abandoned, status: "processing", attempt: randomUUID(), deadline: now - 1,
        expiresAt: now + 86_400_000, warnings: [], chunks: 0, digest: "",
      };
      const pending = db.doc(userPath(a.localId) + "/jobQueues/exports");
      const inactive = db.doc(userPath(b.localId) + "/jobQueues/exports");
      const block = db.doc(userPath(b.localId) + "/exports/j_" + expired + "/solanoChunks/0");
      await pending.set({ jobs: [row] });
      await inactive.set({ jobs: [{ ...row, status: "ready", jobId: expired, chunks: 1, expiresAt: now - 1 }] });
      await block.set({ bytes: Buffer.of(1), expiresAt: new Date(now - 1) });

      second.listen(0, config.host);
      await once(second, "listening");
      await vi.waitFor(async () => {
        expect((await pending.get()).get("jobs")[0].status).toBe("ready");
        expect((await inactive.get()).exists).toBe(false);
        expect((await block.get()).exists).toBe(false);
      }, { timeout: 7000, interval: 150 });
      const data = await fetch(base(second) + "/jobs/" + abandoned + "/download", { headers });
      expect(data.status).toBe(200);
      expect(await readProject(new Uint8Array(await data.arrayBuffer()))).toEqual({ status: "ok", project });
    } finally {
      await close(first);
      await close(second);
      await deleteApp(app);
    }
  }, 25_000,
);

test.runIf(process.env.FIRESTORE_EMULATOR_HOST && process.env.FIREBASE_AUTH_EMULATOR_HOST)(
  "SM-51 · dois processos Node compartilham uma vaga e o cancelamento entre eles",
  async () => {
    const config = configuration({ ...process.env, ALLOWED_ORIGINS: "http://localhost:5173" });
    expect(config.host).toBe("127.0.0.1");
    const app = initializeApp({ projectId: config.projectId }, randomUUID());
    const api = firebaseApi(app, config.origins, { renderers: { mp3: () => Uint8Array.of(2) } });
    const child = fork(new URL("./jobs/process.ts", import.meta.url), [], {
      execArgv: ["--import", "tsx"],
      env: {
        GOOGLE_CLOUD_PROJECT: config.projectId, ALLOWED_ORIGINS: "http://localhost:5173",
        FIRESTORE_EMULATOR_HOST: process.env.FIRESTORE_EMULATOR_HOST,
        FIREBASE_AUTH_EMULATOR_HOST: process.env.FIREBASE_AUTH_EMULATOR_HOST,
      },
    });
    const events: unknown[] = [];
    child.on("message", data => events.push(data));
    try {
      api.listen(0, config.host);
      await once(api, "listening");
      const a = await account();
      const headers = { Authorization: "Bearer " + a.idToken, "Content-Type": "application/json" };
      const project = createScore("Controle de dois processos", "flute", 1);
      const local = "http://127.0.0.1:" + (api.address() as AddressInfo).port;
      const saved = await fetch(local + "/scores/" + project.score.id + "/revisions", {
        method: "POST", headers, body: JSON.stringify({ operationId: "v1", base: 0, project }),
      });
      expect(saved.status).toBe(200);
      await vi.waitFor(() => expect(events[0]).toEqual(expect.any(Number)), { timeout: 12000 });
      const remote = "http://127.0.0.1:" + events[0];
      async function submit(server: string, operationId: string) {
        const response = await fetch(server + "/exports", {
          method: "POST", headers, body: JSON.stringify({ scoreId: project.score.id,
            revisionId: 1, format: "mp3", operationId }),
        });
        expect(response.status).toBe(202);
        return "/jobs/" + (await response.json()).jobId;
      }
      const first = await submit(remote, "primeiro");
      await vi.waitFor(() => expect(events).toContain("started"), { timeout: 5000 });
      const second = await submit(local, "segundo");
      expect((await fetch(local + first, { method: "DELETE", headers })).status).toBe(200);
      await vi.waitFor(() => expect(events).toContain("stopping"), { timeout: 5000 });
      const pending = await fetch(local + second, { headers });
      expect((await pending.json()).status).toBe("queued");
      expect((await fetch(remote + first + "/download", { headers })).status).toBe(409);
      child.send("release");
      await vi.waitFor(async () => {
        const done = await fetch(local + second, { headers });
        expect((await done.json()).status).toBe("ready");
      }, { timeout: 5000 });
      const bytes = await fetch(local + second + "/download", { headers });
      expect([...new Uint8Array(await bytes.arrayBuffer())]).toEqual([2]);
      expect((await fetch(local + first + "/download", { headers })).status).toBe(409);
    } finally {
      if (child.connected) child.disconnect();
      if (child.exitCode === null && !child.signalCode) {
        const fallback = setTimeout(() => child.kill("SIGKILL"), 3000);
        try { await once(child, "exit"); } finally { clearTimeout(fallback); }
      }
      if (api.listening) {
        const closed = once(api, "close");
        api.close();
        api.closeAllConnections();
        await closed;
      }
      await deleteApp(app);
    }
  }, 40000,
);
