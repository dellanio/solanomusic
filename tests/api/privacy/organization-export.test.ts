import { expect, test } from "vitest";
import { unzipSync } from "fflate";
import { CloudApi } from "../../../src/web/cloud/client";
import { DraftStore } from "../../../src/web/drafts";
import { setup, owner, path } from "./fixture";

test("a portabilidade inclui a organização em separado do projeto musical", async () => {
  const { baseUrl, save, call } = await setup();
  await save(0);
  const fields = { favorite: true, tags: ["turno"], folder: "Aulas" };
  await call(path + "/organize", { ...fields, base: 1, version: 0 });
  const api = new CloudApi(baseUrl, async () => owner);
  const volume = await api.dataVolumes(new DraftStore(owner, false)).next();
  if (volume.done) throw new Error("Volume ausente.");
  const files = unzipSync(volume.value.bytes);
  const metadata = JSON.parse(new TextDecoder().decode(files["manifesto.json"]));
  expect(metadata.organization).toEqual([{ id: "pauta", ...fields }]);
});
