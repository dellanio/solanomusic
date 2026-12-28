import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";
import { test, expect } from "vitest";
import { initializeApp, deleteApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { configuration } from "../../src/api/http";
import { firebaseApi } from "../../src/api/firebase";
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
    } finally {
      api.close();
      await once(api, "close");
      await deleteApp(app);
    }
  },
  60000,
);
