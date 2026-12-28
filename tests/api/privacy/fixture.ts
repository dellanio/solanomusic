import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { onTestFinished } from "vitest";
import { createApi } from "../../../src/api/http";
import { Scores, type Documents } from "../../../src/api/scores";
import type { JobOptions } from "../../../src/api/jobs/start";
import { createScore } from "../../../src/web/music";

export const owner = "ana";
export const other = "bia";
export const day = 86_400_000;
export const path = "/scores/pauta";

export async function setup(options: JobOptions = {}) {
  const rows = new Map<string, unknown>();
  const clock = { now: Date.now(), fail: "", authAge: 0, failIdentity: false };
  const removed = new Set<string>();
  const read = async (key: string) => structuredClone(rows.get(key));
  let tail = Promise.resolve();
  const db: Documents & {
    eraseCollection(path: string): Promise<void>;
    identity: { active(uid: string): Promise<boolean>; remove(uid: string): Promise<void> };
  } = {
    read,
    identity: {
      async active(uid) { return !removed.has(uid); },
      async remove(uid) {
        if (clock.failIdentity) throw new Error("Falha de controle " + uid);
        removed.add(uid);
      },
    },
    async list(path) {
      return [...rows].filter(([key]) => key.slice(0, key.lastIndexOf("/")) === path)
        .map(([, value]) => structuredClone(value));
    },
    async eraseCollection(path) {
      for (const key of rows.keys()) if (key.startsWith(path + "/")) {
        rows.delete(key);
        if (path === clock.fail) {
          clock.fail = "";
          throw new Error("Falha injetada. Não revelar o caminho " + key);
        }
      }
    },
    atomic(work) {
      const run = tail.then(async () => {
        const changes = new Map<string, unknown>();
        const result = await work({
          read, write: (key, data) => changes.set(key, structuredClone(data)),
          remove: key => changes.set(key, undefined),
        });
        changes.forEach((value, key) => value === undefined ? rows.delete(key) : rows.set(key, value));
        return result;
      });
      tail = run.then(() => undefined, () => undefined);
      return run;
    },
  };
  const origin = "http://localhost:5173";
  const scores = new Scores(db, () => clock.now);
  const api = createApi(scores, [origin], async uid => {
    if (removed.has(uid)) throw { code: "auth/user-not-found" };
    return {
      uid, email: uid + "@example.test", auth_time: Math.floor((clock.now - clock.authAge) / 1000),
      firebase: { sign_in_provider: "google.com" }, ignored: "credencial-de-controle",
    };
  }, { ...options, now: () => clock.now });
  api.listen(0, "127.0.0.1");
  await once(api, "listening");
  onTestFinished(async () => {
    const closed = once(api, "close");
    api.close();
    api.closeAllConnections();
    await closed;
  });
  const baseUrl = "http://127.0.0.1:" + (api.address() as AddressInfo).port;
  const call = async (url: string, body?: object, uid = owner) => {
    const response = await fetch(baseUrl + url, {
      method: body ? "POST" : "GET",
      headers: { Origin: origin, Authorization: "Bearer " + uid, "Content-Type": "application/json" },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const json = response.headers.get("content-type")?.includes("application/json");
    return {
      status: response.status, headers: response.headers,
      data: json ? await response.json() : new Uint8Array(await response.arrayBuffer()),
    };
  };
  const project = createScore("Partitura de controle", "flute", 2);
  project.score.id = "pauta";
  const save = (base: number, uid = owner) =>
    call(path + "/revisions", { project, base, operationId: "r" + (base + 1) }, uid);
  const move = (base = 1, operationId = "mover", uid = owner) =>
    call(path + "/trash", { base, operationId }, uid);
  return { baseUrl, project, rows, clock, call, save, move, removed, scores };
}
