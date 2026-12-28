import { expect, test } from "vitest";
import { unzipSync } from "fflate";
import { readProject } from "../../../src/core/archive";
import { CloudApi } from "../../../src/web/cloud/client";
import { DraftStore } from "../../../src/web/drafts";
import { setup, owner, other } from "./fixture";

type Volume = { bytes: Uint8Array; more: boolean; number: number };
type Portable = CloudApi & { dataVolumes?: (store: DraftStore, limit?: number) => AsyncIterable<Volume> };

test("exporta revisões, pendências e metadados da lixeira em volumes sem credenciais nem dados alheios", async () => {
  const { baseUrl, project, call, save } = await setup();
  const api: Portable = new CloudApi(baseUrl, async () => owner);
  const drafts = new DraftStore(owner, false);
  const initial = structuredClone(project);
  await save(0);
  project.score.title = "Final";
  await save(1);
  const deleted = structuredClone(project);
  deleted.score.id = "apagada";
  deleted.score.title = "Descarte";
  await call("/scores/apagada/revisions", { project: deleted, base: 0, operationId: "apagada" });
  await call("/scores/apagada/trash", { operationId: "remover", base: 1 });
  const theirs = structuredClone(project);
  theirs.score.title = "Privado de outra pessoa";
  await call("/scores/pauta/revisions", { project: theirs, base: 0, operationId: "outro" }, other);
  await drafts.cache("salva", project, 2);
  project.score.title = "Edição local";
  const pending = await drafts.save("rascunho", project, 2);
  const volumes: Volume[] = [];
  for await (const part of api.dataVolumes?.(drafts, 1) ?? []) volumes.push(part);
  expect(volumes.map(v => [v.number, v.more])).toEqual([[1,true],[2,true],[3,false]]);
  const seen: string[] = [];
  for (const volume of volumes) {
    const files = unzipSync(volume.bytes);
    const json = new TextDecoder().decode(files["manifesto.json"]);
    const meta = JSON.parse(json);
    expect(meta).toMatchObject({
      format: "solanomusic-account", version: 1, number: volume.number, more: volume.more,
      account: { id: owner, email: owner + "@example.test", provider: "google.com" },
      trash: [{ id: "apagada", title: "Descarte", revision: 1 }],
    });
    for (const leak of ["credencial-de-controle", theirs.score.title, "trashId", pending.operation!.operationId, "operationId"])
      expect(json).not.toContain(leak);
    expect(meta.files).toHaveLength(1);
    const item = meta.files[0];
    expect(Object.keys(files).sort()).toEqual(["manifesto.json", item.path].sort());
    const result = await readProject(files[item.path]!);
    expect(result.status).toBe("ok");
    if (result.status !== "ok") throw new Error("Projeto inválido");
    expect(result.project.score.title).toBe(item.title);
    seen.push(item.source + ":" + item.revision + ":" + item.title);
  }
  expect(seen.sort()).toEqual([
    "account:1:" + initial.score.title, "account:2:Final", "draft:2:Edição local",
  ]);
  expect((await drafts.get("rascunho"))?.operation).toEqual(pending.operation);
  const foreignDrafts = new DraftStore(other, false);
  const read = async () => {
    for await (const part of api.dataVolumes?.(foreignDrafts) ?? []) return part;
  };
  await expect(read()).rejects.toThrow();
});
