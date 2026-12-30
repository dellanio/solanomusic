import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { readFile, realpath, writeFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { expect, test } from "vitest";
import { firebaseApi } from "../../src/api/firebase";
import { userPath } from "../../src/api/scores";
import { readProject, type Project } from "../../src/core/archive";
import { createScore } from "../../src/web/music";
import { operationalRecovery } from "./recovery-operational";
import { checkEnvironment, describeBackup, restoreBackup } from "../../tools/qa/recovery";

const id = "ensaio-isolado";
const origin = "http://127.0.0.1:5173";
const revisionPath = "/scores/" + id;
const json = { "Content-Type": "application/json" };
const enabled = Boolean(process.env.SOLANO_RECOVERY_STAGE && process.env.FIRESTORE_EMULATOR_HOST &&
  process.env.FIREBASE_AUTH_EMULATOR_HOST);

function sameProject(actual: Project, expected: Project) {
  // Comparar os dados serializáveis mesmo quando o cliente usa outro contexto JavaScript.
  return isDeepStrictEqual(JSON.parse(JSON.stringify(actual)), JSON.parse(JSON.stringify(expected)));
}

function fixture() {
  const project = createScore("Ensaio de recuperação", "guitar", 2);
  project.score.id = id;
  project.score.revision = 1;
  const part = project.score.parts[0]!;
  part.measures.forEach((measure, index) => {
    const voice = measure.voices[0]!;
    voice.events = [{
      kind: "note", id: voice.events[0]!.id, start: [0, 1], duration: [1, 1],
      midi: 60, tab: { string: 2, fret: 1 }, extra: [64], extraTabs: [{ string: 1, fret: 0 }],
      marks: index === 0 ? ["tie"] : [], lyrics: ["Lá"],
    }];
  });
  project.layouts.breaks = part.measures.map(m => m.id);
  project.layouts.overrides = [{ partId: part.id, pageBreaks: [part.measures[1]!.id] }];
  return project;
}

async function account() {
  const subject = randomUUID();
  const claims = { sub: subject, email: subject + "@example.com", email_verified: true };
  const response = await fetch(
    "http://" + process.env.FIREBASE_AUTH_EMULATOR_HOST +
      "/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=demo-solano",
    { method: "POST", redirect: "error", headers: json, body: JSON.stringify({
      requestUri: origin, returnSecureToken: true,
      postBody: new URLSearchParams({ id_token: JSON.stringify(claims), providerId: "google.com" }).toString(),
    }) },
  );
  expect(response.status).toBe(200);
  return await response.json() as { idToken: string; localId: string };
}

test.runIf(enabled)("SM-60 · revisar, isolar, reparar e restaurar o histórico sintético", async () => {
  const { stage, projectId } = checkEnvironment(process.env);
  const folder = await realpath(process.env.SOLANO_RECOVERY_DIR!);
  expect(dirname(folder)).toBe(await realpath(tmpdir()));
  expect(/^solano-recuperacao-[a-zA-Z0-9]+$/.test(basename(folder))).toBe(true);
  const mark = (step: string) => writeFile(join(folder, stage + ".check"), step, { mode: 0o600 });
  await mark("ambiente");
  const app = initializeApp({ projectId }, randomUUID());
  const clock = { now: Date.now() };
  const api = firebaseApi(app, [origin], { now: () => clock.now });
  api.listen(0, "127.0.0.1");
  await once(api, "listening");
  try {
    const baseUrl = "http://127.0.0.1:" + (api.address() as AddressInfo).port;
    const [a, b] = await Promise.all([account(), account()]);
    const call = (path: string, body?: unknown, user = a) =>
      fetch(baseUrl + path, {
        method: body ? "POST" : "GET", redirect: "error", signal: AbortSignal.timeout(10_000),
        headers: { ...json, Authorization: "Bearer " + user.idToken },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    const head = async () => (await call(revisionPath)).json();
    const save = async (project: Project, revision: number) => {
      const request = { project, base: revision - 1, operationId: "gravar-" + revision };
      const response = await call(revisionPath + "/revisions", request);
      expect(response.status).toBe(200);
      expect((await response.json()).revision).toBe(revision);
      // Repetir como se a confirmação tivesse se perdido.
      const again = await call(revisionPath + "/revisions", request);
      expect((await again.json()).revision).toBe(revision);
    };
    const check = async (revision: number, expected: Project) => {
      const result = await head();
      expect(result.revision).toBe(revision);
      expect(sameProject(result.project, expected)).toBe(true);
    };
    const file = (n: number) => join(folder, "r" + n + ".solano");
    const manifestFile = join(folder, "manifest.json");
    await mark("titulares");
    expect((await call(revisionPath)).status).toBe(404);
    expect((await call(revisionPath, undefined, b)).status).toBe(404);
    if (stage === "source") {
      const first = fixture();
      const second = structuredClone(first);
      second.score.title = "Segunda revisão";
      second.score.revision = 2;
      await save(first, 1);
      await save(second, 2);
      const conflict = await call(revisionPath + "/revisions", { project: first, base: 1, operationId: "aba" });
      expect(conflict.status).toBe(409);
      await check(2, second);
      await mark("exportacoes");
      const files: Uint8Array[] = [];
      for (const revisionId of [1, 2]) {
        const response = await call("/exports", {
          scoreId: id, format: "solano", revisionId, operationId: "copia-" + revisionId,
        });
        expect(response.status).toBe(202);
        const job = "/jobs/" + (await response.json()).jobId;
        await expect.poll(async () => (await (await call(job)).json()).status, { timeout: 12_000 }).toBe("ready");
        expect((await call(job, undefined, b)).status).toBe(404);
        expect((await call(job + "/download", undefined, b)).status).toBe(404);
        const bytes = new Uint8Array(await (await call(job + "/download")).arrayBuffer());
        const decoded = await readProject(bytes);
        expect(decoded.status === "ok" && sameProject(decoded.project, revisionId === 1 ? first : second)).toBe(true);
        files.push(bytes);
        await writeFile(file(revisionId), bytes, { flag: "wx", mode: 0o600 });
      }
      await writeFile(manifestFile, JSON.stringify(await describeBackup(id, files)), { flag: "wx", mode: 0o600 });
    } else {
      await mark("integridade");
      const manifest: unknown = JSON.parse(await readFile(manifestFile, "utf8"));
      const [first, second] = await Promise.all([readFile(file(1)), readFile(file(2))]);
      const broken = Buffer.from(second);
      broken[40] = broken[40]! ^ 1;
      for (const invalid of [[first], [first, broken], [second, first]]) {
        await expect(restoreBackup(manifest, invalid, save)).rejects.toThrow();
        expect((await call(revisionPath)).status).toBe(404);
      }
      const copies = await restoreBackup(manifest, [first, second], save);
      expect(copies.length).toBe(2);
      await check(2, copies[1]!);
      await mark("isolamento");
      for (const path of ["", "/revisions", "/revisions/1"]) {
        expect((await call(revisionPath + path, undefined, b)).status).toBe(404);
      }
      const denied = await call(revisionPath + "/restore", { base: 0, from: 1, operationId: "alheia" }, b);
      expect(denied.status).toBe(404);

      await mark("reparo");
      // Só o primeiro bloco recém-criado desta obra sintética no segundo emulador.
      const db = getFirestore(app);
      const chunk = db.doc(userPath(a.localId) + "/scores/s_" + id + "/revisions/2/solanoChunks/0");
      expect((await chunk.get()).exists).toBe(true);
      expect(second.length).toBeLessThan(768 * 1024);
      await chunk.delete();
      expect((await call(revisionPath)).status).toBe(500);
      expect((await call(revisionPath + "/revisions/1")).status).toBe(200);
      await chunk.set({ bytes: Buffer.from([1, 2, 3]) });
      expect((await call(revisionPath)).status).toBe(500);
      await chunk.set({ bytes: second });
      await check(2, copies[1]!);

      await mark("historico");
      for (const from of [1, 2]) {
        const response = await call(revisionPath + "/restore", {
          from, base: from + 1, operationId: "restaurar-" + from,
        });
        expect(response.status).toBe(200);
        await check(from + 2, copies[from - 1]!);
      }
      const history = await (await call(revisionPath + "/revisions")).json();
      expect(history.revisions.map((r: { revision: number }) => r.revision)).toEqual([4, 3, 2, 1]);

      // Simular uma confirmação perdida até depois da limpeza da origem.
      const start = clock.now;
      clock.now += 30 * 86_400_000;
      const retained = await (await call(revisionPath + "/revisions")).json();
      expect(retained.revisions.map((r: { revision: number }) => r.revision)).toEqual([4]);
      expect((await chunk.get()).exists).toBe(false);
      const retry = { from: 2, base: 3, operationId: "restaurar-2" };
      const confirmed = await call(revisionPath + "/restore", retry);
      expect(confirmed.status).toBe(200);
      expect(await confirmed.json()).toMatchObject({ revision: 4, restoredFrom: 2, updated: start });
      await check(4, copies[1]!);
      clock.now = start;
    }
    await operationalRecovery({ folder, stage, users: [a, b], db: getFirestore(app), call, mark, clock });
    await mark("ok");
  } finally {
    api.close();
    await once(api, "close");
    await deleteApp(app);
  }
}, 180_000);
