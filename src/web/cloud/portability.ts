import { strToU8, zipSync } from "fflate";
import { writeProject } from "../../core/archive";
import type { DraftStore } from "../drafts";
import type { CloudApi } from "./client";
import type { LibraryItem } from "../../core/library";

const bytesLimit = 16 * 1024 * 1024;
const maxFiles = 64;
type File = {
  path: string;
  id: string;
  title: string;
  source: "account" | "draft";
  revision: number;
  updated: number;
  name?: string;
  restoredFrom?: number;
};
export type Volume = { bytes: Uint8Array; number: number; more: boolean };

async function* projects(api: CloudApi, store: DraftStore, items: LibraryItem[]) {
  for (const item of items) {
    const history = await api.history(item.id);
    if (!history.some(row => row.revision === item.revision))
      throw new Error("A biblioteca mudou durante a exportação. Inicie a cópia novamente.");
    for (const revision of history) {
      const { project, updated } = await api.read(item.id, revision.revision);
      if (updated !== revision.updated)
        throw new Error("A revisão mudou durante a exportação. Inicie a cópia novamente.");
      yield {
        source: "account" as const, revision: revision.revision, project, updated,
        ...("name" in revision && typeof revision.name === "string" ? { name: revision.name } : {}),
        ...("restoredFrom" in revision && typeof revision.restoredFrom === "number" ?
          { restoredFrom: revision.restoredFrom } : {}),
      };
    }
  }
  for (const row of await store.list()) {
    if (!row.operation) continue;
    yield { source: "draft" as const, revision: row.base, project: row.project, updated: row.updated };
  }
}

// Um volume por gesto do usuário, com tamanho limitado. Caminhos numéricos
// não dependem do título da obra nem incluem IDs das operações de rede.
export async function* volumes(api: CloudApi, store: DraftStore, limit = maxFiles): AsyncGenerator<Volume> {
  if (!Number.isInteger(limit) || limit < 1 || limit > maxFiles) throw new RangeError("Limite inválido.");
  const account = await api.account();
  if (store.uid !== account.id) throw new Error("A sessão mudou. Reabra sua conta antes de baixar os dados.");
  const items = await api.list();
  const organization = items.map(({ id, card: { folder, tags, favorite } }) =>
    ({ id, folder, tags, favorite }));
  const trash = (await api.trashList()).map(({ id, title, revision, updated, deletedAt, expiresAt }) =>
    ({ id, title, revision, updated, deletedAt, expiresAt }));
  const created = new Date().toISOString();
  let number = 1;
  let count = 0;
  let size = 0;
  let files: File[] = [];
  let entries: Record<string, Uint8Array> = {};
  function packageVolume(more: boolean): Volume {
    const manifest = {
      format: "solanomusic-account", version: 1, number, more, created, account, organization, trash, files,
      scope: "Revisões disponíveis e edições pendentes deste aparelho. Restaure obras da lixeira para incluir seu conteúdo.",
    };
    const header = strToU8(JSON.stringify(manifest, null, 2));
    if (header.length > 2 * 1024 * 1024)
      throw new Error("A lista de arquivos é grande demais. Baixe as obras individualmente.");
    const bytes = zipSync({ "manifesto.json": header, ...entries }, { level: 0 });
    entries = {};
    files = [];
    size = 0;
    return { number: number++, bytes, more };
  }
  for await (const { project, ...meta } of projects(api, store, items)) {
    const bytes = await writeProject(project);
    if (files.length && (files.length >= limit || size + bytes.byteLength > bytesLimit))
      yield packageVolume(true);
    const folder = meta.source === "account" ? "partituras" : "rascunhos";
    const path = folder + "/" + (++count) + "-r" + meta.revision + ".solano";
    entries[path] = bytes;
    files.push({ ...meta, path, id: project.score.id, title: project.score.title });
    size += bytes.byteLength;
  }
  yield packageVolume(false);
}
