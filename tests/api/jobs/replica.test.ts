import { expect, test } from "vitest";
import { JobStore } from "../../../src/api/jobs/store";
import { userPath } from "../../../src/api/scores";
import { day, other, owner, path, setup } from "../privacy/fixture";

test.each(["ausente", "trocado", "vazio", "excedente"])(
  "SM-60 · um bloco %s retira a réplica de pronta e conserva a obra e a outra conta", async fault => {
    const source = new Uint8Array(900_000).fill(1);
    const { call, rows, save, project } = await setup({ renderers: {
      pdf: value => value.score.title === "Obra B" ? new Uint8Array(900_000).fill(2) : source,
    } });
    const request = { scoreId: "pauta", revisionId: 1, format: "pdf", operationId: "entrega" };
    const ready = async (uid: string, input = request) => {
      const jobId = (await call("/exports", input, uid)).data.jobId;
      const url = "/jobs/" + jobId;
      await expect.poll(async () => (await call(url, undefined, uid)).data.status).toBe("ready");
      return { jobId, url, dir: userPath(uid) + "/exports/j_" + jobId + "/solanoChunks/" };
    };
    await save(0);
    const a = await ready(owner);
    project.score.title = "Obra B";
    await save(0, other);
    const b = await ready(other);
    if (fault === "ausente") rows.delete(a.dir + "1");
    if (fault === "trocado") rows.set(a.dir + "1", rows.get(b.dir + "1"));
    if (fault === "vazio") rows.set(a.dir + "0", { bytes: new Uint8Array() });
    if (fault === "excedente") {
      const key = userPath(owner) + "/jobQueues/exports";
      const queue = rows.get(key) as { jobs: { chunks: number }[] };
      queue.jobs[0]!.chunks = 3;
      rows.set(a.dir + "2", { bytes: new Uint8Array() });
    }
    expect((await call(a.url + "/download", undefined, other)).status).toBe(404);
    expect((await call(a.url)).data.status).toBe("ready");
    expect((await call(a.url + "/download")).status).toBe(404);
    const state = (await call(a.url)).data;
    expect(state).toMatchObject({ status: "failed", warnings: [expect.stringMatching(/integridade/i)] });
    expect(state).not.toHaveProperty("download");
    expect(JSON.stringify(state)).not.toMatch(/Obra B|solanoUsers|solanoChunks|credencial/);
    expect([...rows.keys()].some(key => key.startsWith(a.dir))).toBe(false);
    expect((await call("/exports", request)).data).toMatchObject({ status: "failed", jobId: a.jobId });
    expect((await call(path)).status).toBe(200);
    const retry = await ready(owner, { ...request, operationId: "outra-entrega" });
    expect(Buffer.from((await call(retry.url + "/download")).data).equals(source)).toBe(true);
    const second = await call(b.url + "/download", undefined, other);
    expect(Buffer.from(second.data).equals(new Uint8Array(900_000).fill(2))).toBe(true);
  },
);

async function readyCopy() {
  const { call, rows, save, scores, clock } = await setup();
  await save(0);
  const request = { scoreId: "pauta", revisionId: 1, format: "solano", operationId: "copia" };
  const id: string = (await call("/exports", request)).data.jobId;
  const store = new JobStore(scores.db, () => clock.now);
  await expect.poll(async () => (await store.get(owner, id)).status).toBe("ready");
  const key = userPath(owner) + "/exports/j_" + id + "/solanoChunks/0";
  expect(rows.has(key)).toBe(true);
  return { rows, clock, store, id, key, scores };
}

test.each(["cancelamento", "vencimento"])(
  "SM-60 · dano detectado depois de %s não reativa o pedido nem muda a decisão", async reason => {
    const { rows, clock, store, id, key, scores } = await readyCopy();
    rows.set(key, { bytes: new Uint8Array() });
    const get = store.get.bind(store);
    const concurrent = new JobStore(scores.db, () => clock.now);
    let reads = 0;
    store.get = async (uid, job) => {
      const snapshot = await get(uid, job);
      if (++reads === 2) {
        // A decisão ocorre depois da última consulta de autorização, antes
        // da transação que removeria a entrega danificada.
        if (reason === "cancelamento") await concurrent.cancel(owner, id);
        else clock.now += day;
      }
      return snapshot;
    };
    await expect(store.download(owner, id)).rejects.toMatchObject({ status: 404 });
    expect(reads).toBe(2);
    if (reason === "cancelamento")
      expect(await concurrent.get(owner, id)).toMatchObject({ status: "cancelled", warnings: [] });
    else await expect(concurrent.get(owner, id)).rejects.toMatchObject({ status: 404 });
    expect(rows.has(key)).toBe(false);
  },
);

test("SM-60 · falha transitória do banco mantém a réplica íntegra para repetir o download", async () => {
  const { store, scores, rows, id, key } = await readyCopy();
  const read = scores.db.read.bind(scores.db);
  scores.db.read = async name => {
    if (name === key) throw new Error("Indisponibilidade de controle");
    return read(name);
  };
  await expect(store.download(owner, id)).rejects.toThrow("Indisponibilidade de controle");
  scores.db.read = read;
  expect((await store.get(owner, id)).status).toBe("ready");
  const expected = rows.get(key) as { bytes: Uint8Array };
  expect((await store.download(owner, id)).bytes.equals(expected.bytes)).toBe(true);
});
