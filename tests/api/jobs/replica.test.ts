import { expect, test } from "vitest";
import { userPath } from "../../../src/api/scores";
import { other, owner, path, setup } from "../privacy/fixture";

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
