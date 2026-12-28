import { afterEach, expect, test, vi } from "vitest";
import { CloudApi, patchSummary, type Remote } from "../../src/web/cloud/client";
import { createScore } from "../../src/web/music";
import { setup, owner, path } from "../api/privacy/fixture";
import { pathOf } from "../../src/api/scores";

afterEach(() => vi.unstubAllGlobals());
type Recovery = { lastGood(id: string, before: number): Promise<Remote | null> };

test("SM-27 · percorrer somente o histórico da obra e recuperar a última revisão íntegra", async () => {
  const { project, rows, call, save, baseUrl } = await setup();
  const root = pathOf(owner, "pauta");
  const first = structuredClone(project);
  await save(0);
  await call(path + "/name", { revision: 1, base: 1, previous: "", label: "Referência" });
  project.score.parts[0]!.measures.pop();
  await save(1);
  await save(2);
  for (const n of [2, 3]) rows.delete(root + "/revisions/" + n + "/solanoChunks/0");
  delete (rows.get(root) as Record<string, unknown>).card;
  const client = new CloudApi(baseUrl, async () => owner);
  await expect(client.read("pauta")).rejects.toMatchObject({ code: "revision_damaged", revision: 3, status: 500 });
  expect(await client.list()).toMatchObject([{ id: "pauta", damaged: true }]);
  expect((await client.history("pauta"))[2]).toMatchObject({ revision: 1, name: "Referência", checkpoint: "structure" });
  const recovery = client as CloudApi & Recovery;
  await expect(recovery.lastGood("pauta", 3)).resolves.toMatchObject({ revision: 1, project: first });
  rows.delete(root + "/revisions/1/solanoChunks/0");
  await expect(recovery.lastGood("pauta", 3)).resolves.toBeNull();
});

test.each([401, 403, 500, 503])("SM-27 · uma falha %i sem diagnóstico não é corrupção nem permissão para recuar", async status => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json({ revisions: [2, 1].map(revision => ({ title: "Teste", updated: 1, revision })) }))
    .mockImplementation(async () => Response.json({ error: "Não reproduzir" }, { status }));
  vi.stubGlobal("fetch", fetch);
  const client = new CloudApi("http://127.0.0.1:9000", async () => "controle") as CloudApi & Recovery;
  await expect(client.lastGood("pauta", 3)).rejects.toMatchObject({ status });
  expect(fetch.mock.calls.some(([url]) => String(url).endsWith("/revisions/1"))).toBe(false);
});

test("SM-26 · comparar autoria e total de compassos sem atribuir a diferença à página", () => {
  const left = createScore("Estudo", "flute", 2);
  left.layouts.composer = "Grupo A";
  left.layouts.arranger = "Arranjo A";
  const right = structuredClone(left);
  right.layouts.composer = "Grupo B";
  right.layouts.arranger = "Arranjo B";
  right.score.parts[0]!.measures.pop();
  const text = patchSummary(left, right);
  expect(text).toMatch(/autoria/i);
  expect(text).toMatch(/2 compassos.*1 compasso/i);
  expect(text).not.toMatch(/página ou andamento/i);
  expect(patchSummary(left, left)).toMatch(/coincide/i);
});
