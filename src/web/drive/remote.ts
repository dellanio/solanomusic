import { z } from "zod";
import { folderMime, type DriveFolder } from "./picker";

export const categories = {
  scores: "Minhas partituras", arrangements: "Arranjos", exercises: "Exercícios", exports: "Exportações",
};
export type DriveCategory = keyof typeof categories;
const base = "https://www.googleapis.com/drive/v3/files";
const id = z.string().regex(/^[\w-]+$/);
const binding = z.object({ id, confirmed: z.boolean() });
const badFolder = () => new Error("O destino automático mudou ou não está disponível. Escolha outra pasta.");
type Send = (url: string, init?: RequestInit) => Promise<Response>;

// O servidor recebe a identidade reservada pelo Drive. Uma resposta perdida
// não autoriza gerar outro ID. Nos aparelhos compartilhados a reserva é volátil.
export class RemoteIds {
  private memory = new Map<string, z.infer<typeof binding>>();
  private prefix = "";
  private erased = false;
  clear() { this.memory.clear(); }
  scope(ownerHash: string) {
    this.prefix = "solano:drive:reserva:1:" + ownerHash + ":";
  }
  erase() {
    this.clear();
    this.erased = true;
    if (!this.prefix || !globalThis.localStorage) return;
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key?.startsWith(this.prefix)) localStorage.removeItem(key);
    }
  }
  private storageKey(key: string) {
    if (!this.prefix || this.erased) throw new Error("Sessão de sincronização encerrada.");
    return this.prefix + key;
  }
  get(key: string, trusted: boolean) {
    if (!trusted) return this.memory.get(key);
    const data = localStorage.getItem(this.storageKey(key));
    return data === null ? undefined : binding.parse(JSON.parse(data));
  }
  keep(key: string, trusted: boolean, fileId: string, confirmed: boolean) {
    const record = {id: id.parse(fileId), confirmed};
    if (trusted) localStorage.setItem(this.storageKey(key), JSON.stringify(record));
    else this.memory.set(key, record);
  }
  async reserve(key: string, trusted: boolean, send: Send) {
    const stored = this.get(key, trusted);
    if (stored) return stored.id;
    const reply = await send(base + "/generateIds?count=1&space=drive&type=files");
    const generated = z.object({ids:z.tuple([id])}).parse(await reply.json()).ids[0];
    const other = this.get(key, trusted);
    if (other) return other.id;
    this.keep(key, trusted, generated, false);
    return generated;
  }
}

export async function lookup(send: Send, marker: string) {
  const params = new URLSearchParams({
    q: "trashed = false and appProperties has { key='solanoAuto' and value='" + id.parse(marker) + "' }",
    spaces: "drive", fields: "nextPageToken,incompleteSearch,files(id)", pageSize: "2",
    supportsAllDrives: "true", includeItemsFromAllDrives: "true",
  });
  const page = z.object({files:z.array(z.object({id})), nextPageToken:z.string().optional(),
    incompleteSearch:z.boolean().optional()}).parse(await (await send(base + "?" + params)).json());
  if (page.incompleteSearch || page.nextPageToken || page.files.length > 1)
    throw new Error("Não foi possível identificar um único destino automático no Drive.");
  return page.files[0]?.id;
}

const folderFields = "id,name,mimeType,trashed,capabilities(canAddChildren),parents,appProperties";
const folder = z.object({
  id, name:z.string(), mimeType:z.literal(folderMime), trashed:z.literal(false),
  capabilities:z.object({canAddChildren:z.literal(true)}), parents:z.array(id),
  appProperties:z.object({solanoAuto:id}),
});

export async function ensureFolder(
  send: Send, ids: RemoteIds, trusted: boolean, key: string, name: string, parent: string,
  missing: (error: unknown) => boolean, duplicate: (error: unknown) => boolean,
): Promise<DriveFolder> {
  const params = new URLSearchParams({fields:folderFields, supportsAllDrives:"true"});
  const stored = ids.get(key, trusted);
  const match = stored?.id ?? await lookup(send, key);
  const target = match ?? await ids.reserve(key, trusted, send);
  const read = () => send(base + "/" + target + "?" + params);
  let response: Response | undefined;
  if (match) {
    try { response = await read(); }
    catch (error) {
      if (!missing(error)) throw error;
      if (!stored || stored.confirmed) throw badFolder();
    }
  }
  if (!response) {
    try {
      response = await send(base + "?" + params, {
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({id:target, name, parents:[parent], mimeType:folderMime, appProperties:{solanoAuto:key}}),
      });
    } catch (error) {
      if (!duplicate(error)) throw error;
      response = await read();
    }
  }
  const parsed = folder.safeParse(await response.json());
  if (!parsed.success || parsed.data.id !== target || parsed.data.name !== name ||
      parsed.data.appProperties.solanoAuto !== key || parsed.data.parents.length !== 1 ||
      parsed.data.parents[0] !== parent) throw badFolder();
  ids.keep(key, trusted, target, true);
  return Object.freeze({id:target, name});
}
