import { categories, ensureFolder, lookup, RemoteIds, type DriveCategory } from "./remote";
import { z } from "zod";
import { readProject, writeProject, type Project } from "../../core/archive";
import { identifier } from "../../core/model";
import { authorize, type Grant } from "./oauth";
import { folderMime, selectFolder, type DriveFolder, type PickerConfig } from "./picker";
export type { DriveFolder } from "./picker";
export { preloadDrive } from "./oauth";

export type DriveItem = {
  id: string;
  name: string;
  version: string;
  revision: number;
  scoreId: string;
  requestId: string;
};

export type DriveArtifact = {
  requestId: string;
  scoreId: string;
  revision: number;
  name: string;
  mime: string;
  bytes: Uint8Array;
};

export class DriveChangedError extends Error {
  constructor(reason?: "folder") {
    super(reason === "folder"
      ? "A cópia do Drive mudou de pasta ou o destino não foi confirmado. Confira antes de criar outra cópia."
      : "A cópia do Drive mudou ou foi removida. Salve uma nova cópia para preservar a anterior.");
    this.name = "DriveChangedError";
  }
}
class Missing extends Error {}
class AlreadyExists extends Error {}
type ReceiptSource = "upload" | "search" | "conflict";

const origin = "https://www.googleapis.com";
const base = origin + "/drive/v3";
const uploadPath = "/upload/drive/v3/files";
const mime = "application/octet-stream";
const fields = "id,name,version,size,mimeType,trashed,appProperties,sha256Checksum,parents";
const query = "trashed = false and appProperties has { key='solano' and value='1' }";
const fileId = z.string().regex(/^[\w-]+$/);
const requestKey = identifier.max(100);
const version = z.string().regex(/^\d+$/);
const currentVersion = z.object({ id: fileId, version, trashed: z.literal(false).optional() });
const file = z.object({
  id: fileId,
  name: z.string().min(1),
  version,
  mimeType: z.literal(mime),
  size: z.coerce.number().int().nonnegative(),
  trashed: z.literal(false).optional(),
  sha256Checksum: z.string().optional(),
  parents: z.array(fileId).optional(),
  appProperties: z.object({
    solano: z.literal("1"),
    checksum: z.string().length(64),
    scoreId: identifier,
    scoreEnd: z.string().default(""),
    revision: z.coerce.number().int().positive().safe(),
    requestId: requestKey,
  }),
});

// Os arquivos finais não têm a propriedade "solano" dos projetos editáveis.
const artifactFile = file.extend({
  mimeType: z.string(),
  appProperties: file.shape.appProperties.omit({ solano: true }).extend({
    solanoArtifact: z.literal("1"),
    revision: z.coerce.number().int().nonnegative().safe(),
  }),
});

const extensions = new Map([
  ["application/pdf", ".pdf"],
  ["audio/mpeg", ".mp3"],
  ["audio/midi", ".mid"],
  ["application/vnd.recordare.musicxml+xml", ".musicxml"],
  ["application/vnd.recordare.musicxml", ".mxl"],
  ["application/zip", ".zip"],
]);

async function checksum(bytes: Uint8Array) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(bytes)));
  return Array.from(hash, (n) => n.toString(16).padStart(2, "0")).join("");
}

function toItem(f: z.infer<typeof file>): DriveItem {
  const {
    id,
    name,
    version,
    appProperties: { scoreId, scoreEnd, revision, requestId },
  } = f;
  return { id, name, version, revision, requestId, scoreId: identifier.parse(scoreId + scoreEnd) };
}

// A autorização dura mais do que uma leitura ou transferência. Cancelar uma
// operação libera a tela e mantém a sessão e os IDs que permitem a retomada.
type Operation = Grant & { owner?: Grant };
const lookupTime = 25_000;
const transferTime = 180_000;

async function bounded<T>(
  owner: Grant, milliseconds: number, run: (grant: Operation) => Promise<T>, parent = owner.signal,
): Promise<T> {
  parent.throwIfAborted();
  const deadline = new AbortController();
  const signal = AbortSignal.any([parent, deadline.signal]);
  const timeout = new Error("A operação no Drive demorou demais. Tente novamente.");
  const timer = setTimeout(() => deadline.abort(timeout), milliseconds);
  let stop!: () => void;
  const interrupted = new Promise<never>((_, reject) => {
    stop = () => reject(signal.reason === timeout ? timeout : new Error("Operação no Drive cancelada."));
    signal.addEventListener("abort", stop, { once: true });
  });
  try {
    return await Promise.race([run({ ...owner, owner, signal }), interrupted]);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
  }
}

const expired = () => new Error("A autorização do Drive expirou. Conecte novamente.");
const incomplete = () => new Error("Não foi possível confirmar a cópia. Tente novamente.");
const tooBig = () => new Error("O arquivo do Drive ultrapassa o limite de 8 MiB.");

async function readBytes(response: Response, signal: AbortSignal, expectedSize: number) {
  const reader = response.body?.getReader();
  if (!reader) throw incomplete();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    signal.throwIfAborted();
    if (done) break;
    size += value.byteLength;
    if (size > expectedSize) {
      await reader.cancel();
      throw new DriveChangedError();
    }
    chunks.push(value);
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

function copyName(title: string, revision: number, ordinal: number): string {
  const base = title.replace(/[\\/\p{Cc}]/gu, " ").trim().slice(0, 150) || "Partitura";
  return base + (ordinal > 1 ? " · cópia " + ordinal : "") + " · r" + revision + ".solano";
}

const folderChanged = () => new Error("A pasta de destino mudou. Selecione a pasta novamente ou inicie outro pedido.");
const folderData = z.object({
  id: fileId, name: z.string().min(1).max(1024).regex(/^[^\u0000-\u001f\u007f]+$/),
  mimeType: z.literal(folderMime), trashed: z.literal(false),
  capabilities: z.object({ canAddChildren: z.literal(true) }),
});

type Reservation = {
  folder: DriveFolder | null;
  scoreId: string; revision: number; checksum: string;
  id?: string; writing?: Promise<DriveItem>;
};

type FileContent = Pick<z.infer<typeof file>, "id" | "size" | "version" | "sha256Checksum">;
type ProjectReservation = Reservation & { ordinal: number };
type ArtifactReservation = Reservation & { name: string; mime: string };

export class DriveClient {
  #grant: Grant | undefined;
  #session = new AbortController();
  #reservations = new Map<string, ProjectReservation>();
  #artifacts = new Map<string, ArtifactReservation>();

  #folder: DriveFolder | null = null;
  #known = new WeakSet<DriveFolder>();
  #selection: AbortController | undefined;
  readonly #picker: PickerConfig | undefined;
  readonly #clientId: string;
  readonly #googleId: string;
  readonly #email: string;
  constructor(clientId: string, googleId: string, email: string, picker?: PickerConfig) {
    this.#picker = picker?.key && /^\d+$/.test(picker.appId) ? picker : undefined;
    this.#clientId = clientId;
    this.#googleId = googleId;
    this.#email = email;
  }

  get folder() { return this.#folder; }
  get canPickFolder() { return !!this.#picker; }

  useRoot() {
    this.#selection?.abort();
    this.#folder = null;
  }

  async pickFolder(signal?: AbortSignal) {
    const grant = this.session();
    if (!this.#picker) throw new Error("Este endereço ainda não tem um seletor de pastas configurado.");
    this.#selection?.abort();
    const current = this.#selection = new AbortController();
    const abort = AbortSignal.any([grant.signal, current.signal, ...(signal ? [signal] : [])]);
    try {
      const id = await selectFolder(this.#picker, () => {
        if (this.session() !== grant) throw expired();
        return grant.token;
      }, abort);
      if (!id) return null;
      abort.throwIfAborted();
      const folder = await bounded(grant, lookupTime, op => this.readFolder(op, id), abort);
      abort.throwIfAborted();
      if (grant !== this.session()) throw expired();
      this.#known.add(folder);
      this.#folder = folder;
      return folder;
    } finally {
      if (this.#selection === current) this.#selection = undefined;
    }
  }

  private async readFolder(grant: Grant, id: string) {
    const { signal } = grant;
    const params = new URLSearchParams({
      fields: "id,name,mimeType,trashed,capabilities(canAddChildren)", supportsAllDrives: "true",
    });
    const response = await this.request(grant, base + "/files/" + id + "?" + params)
      .catch(error => {
        if (error instanceof Missing) throw new Error("A pasta do Drive foi removida ou está indisponível.");
        throw error;
      });
    const meta = folderData.safeParse(await response.json().catch(() => null));
    signal.throwIfAborted();
    if (!meta.success || meta.data.id !== id || !meta.data.name.trim())
      throw new Error("Pasta indisponível ou sem permissão para criar arquivos. Escolha outra pasta ou use Meu Drive.");
    return Object.freeze({ id, name: meta.data.name });
  }

  private sendingSession() {
    if (this.#selection) throw new Error("Aguarde a seleção da pasta antes de enviar.");
    return this.session();
  }

  private async verifyFolder(grant: Grant, folder: DriveFolder | null) {
    if (!folder) return;
    if (!this.#known.has(folder)) throw folderChanged();
    const current = await this.readFolder(grant, folder.id);
    if (current.name !== folder.name) throw folderChanged();
  }

  private async verifyParent(
    grant: Grant, folder: DriveFolder | null, item: Pick<z.infer<typeof file>, "id" | "version" | "parents">,
    requestId: string, kind: "project" | "artifact", source: ReceiptSource,
  ) {
    if (folder) {
      if (item.parents?.length !== 1 || item.parents[0] !== folder.id) throw new DriveChangedError("folder");
      return;
    }
    // O envio sem parents cria na raiz. Na retomada, o ID de pasta recebido
    // pode ser de outro destino. "root" é um alias de busca, não esse ID.
    if (source === "upload") return;
    const matches = kind === "project"
      ? await this.find(grant, requestId, true)
      : await this.findArtifact(grant, requestId, true);
    if (matches.length > 1) throw incomplete();
    // Após 409, o GET direto pode enxergar o arquivo antes de qualquer lista.
    // Sem indexação, manter o pedido pendente em vez de sugerir outro envio.
    if (source === "conflict" && matches.length === 0) throw incomplete();
    const root = currentVersion.safeParse(matches[0]);
    if (!root.success || root.data.id !== item.id || root.data.version !== item.version)
      throw new DriveChangedError("folder");
  }

  private nextCopy(scoreId: string, revision: number) {
    return 1 + [...this.#reservations.values()]
      .filter(other => other.scoreId === scoreId && other.revision === revision).length;
  }

  copyName(project: Project, revision: number, requestId?: string) {
    const slot = requestId && this.#reservations.get(requestId);
    return copyName(project.score.title, revision, slot ? slot.ordinal : this.nextCopy(project.score.id, revision));
  }

  reserved(requestId: string) {
    return !!this.#reservations.get(requestId)?.id;
  }

  get connected() {
    return !!this.#grant && Date.now() < this.#grant.expires;
  }

  async connect() {
    if (this.connected) return;
    if (!this.#clientId || !this.#email || !this.#googleId)
      throw new Error("Conecte a conta Google pelo SolanoMusic primeiro.");
    this.#session.abort();
    const session = this.#session = new AbortController();
    const { signal } = session;
    // Só encerrar esta tentativa. Desconectar apagaria a pasta e os pedidos pendentes.
    const timeout = new Error("A conexão com o Drive demorou demais. Tente novamente.");
    const expire = () => session.abort(timeout);
    let timer = setTimeout(expire, 180_000);
    let stop!: () => void;
    const interrupted = new Promise<never>((_, reject) => {
      stop = () => reject(signal.reason === timeout ? timeout : new Error("Autorização do Drive cancelada."));
      signal.addEventListener("abort", stop, { once: true });
    });
    try {
      const grant = await Promise.race([authorize(this.#clientId, this.#googleId, signal), interrupted]);
      signal.throwIfAborted();
      clearTimeout(timer);
      timer = setTimeout(expire, 25_000);
      const about = this.request(grant, base + "/about?fields=user(emailAddress)")
        .then(response => response.json() as Promise<{ user?: { emailAddress?: string } }>);
      const identity = await Promise.race([about, interrupted]);
      signal.throwIfAborted();
      if (identity.user?.emailAddress?.trim().toLowerCase() !== this.#email.trim().toLowerCase()) {
        throw new Error("Selecione a mesma conta Google usada para entrar no SolanoMusic.");
      }
      this.#grant = grant;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", stop);
    }
  }

  // Interrompe o uso local. O revoke do GIS revogaria todas as permissões do app.
  disconnect() {
    this.#session.abort();
    this.useRoot();
    this.#known = new WeakSet();
    this.#grant = undefined;
    this.#reservations.clear();
    this.#artifacts.clear();
    this.#autoIds.clear();
  }

  private session() {
    if (!this.#grant) throw new Error("Conecte o Drive para continuar.");
    if (!this.connected) throw expired();
    return this.#grant;
  }

  private async request(grant: Operation, url: string, init: RequestInit = {}): Promise<Response> {
    grant.signal.throwIfAborted();
    if (Date.now() >= grant.expires) throw expired();
    if (new URL(url).origin !== origin) throw incomplete();
    const headers = new Headers(init.headers);
    headers.set("Authorization", "Bearer " + grant.token);
    let response: Response;
    try {
      response = await fetch(url, {
        ...init,
        headers,
        signal: grant.signal,
        cache: "no-store",
        credentials: "omit",
        redirect: "error",
        referrerPolicy: "no-referrer",
      });
    } catch {
      throw new Error("Conexão com o Drive interrompida. Tente novamente.");
    }
    grant.signal.throwIfAborted();
    if (response.ok) return response;
    if (response.status === 401) {
      if (this.#grant === (grant.owner ?? grant)) this.#grant = undefined;
      throw expired();
    }
    if (response.status === 404) throw new Missing("Arquivo do Drive removido ou indisponível.");
    if (response.status === 412) throw new DriveChangedError();
    if (response.status === 409) throw new AlreadyExists("O Drive já recebeu este pedido.");
    if (response.status === 403) {
      const body = await response.json().catch(() => undefined);
      grant.signal.throwIfAborted();
      const reasons = new Set<string>();
      for (const details of [body?.error?.errors, body?.error?.details]) {
        if (Array.isArray(details)) for (const entry of details) {
          if (typeof entry?.reason === "string") reasons.add(entry.reason);
        }
      }
      if (reasons.has("insufficientPermissions") || reasons.has("ACCESS_TOKEN_SCOPE_INSUFFICIENT")) {
        if (this.#grant === (grant.owner ?? grant)) this.#grant = undefined;
        throw new Error("A autorização do Drive perdeu a permissão necessária. Conecte novamente.");
      }
      if (reasons.has("storageQuotaExceeded"))
        throw new Error("O Google Drive está sem espaço. Baixe uma cópia local.");
      if (reasons.has("rateLimitExceeded") || reasons.has("userRateLimitExceeded"))
        throw new Error("O Drive está ocupado. Tente mais tarde.");
      if (reasons.has("insufficientFilePermissions"))
        throw new Error("Sem permissão para este arquivo. Escolha outro ou baixe uma cópia local.");
      throw new Error("O Google Drive negou o acesso. Verifique as permissões.");
    }
    if (response.status === 429) throw new Error("O Drive está ocupado. Tente mais tarde.");
    if (response.status >= 500)
      throw new Error("Drive temporariamente indisponível. Tente novamente ou baixe uma cópia local.");
    throw new Error("O Drive não confirmou a operação. Tente novamente.");
  }

  private async media(grant: Grant, item: FileContent) {
    const url = base + "/files/" + fileId.parse(item.id);
    try {
      const response = await this.request(grant, url + "?alt=media&supportsAllDrives=true");
      const bytes = await readBytes(response, grant.signal, item.size);
      if (bytes.byteLength !== item.size) throw new DriveChangedError();
      if (item.sha256Checksum) {
        if (item.sha256Checksum.toLowerCase() !== await checksum(bytes)) throw new DriveChangedError();
      } else {
        // Sem um resumo do Drive, só o tamanho não garante que os bytes
        // pertencem à versão escolhida antes de iniciar a leitura.
        const check = await this.request(grant, url + "?supportsAllDrives=true&fields=id,version,trashed");
        const latest = currentVersion.safeParse(await check.json().catch(() => null));
        if (!latest.success || latest.data.id !== item.id || latest.data.version !== item.version)
          throw new DriveChangedError();
      }
      grant.signal.throwIfAborted();
      return bytes;
    } catch (error) {
      if (error instanceof Missing) throw new DriveChangedError();
      throw error;
    }
  }

  // appProperties é preenchido pelo cliente. O próprio Drive pode fornecer o
  // resumo dos bytes. Quando faltar, ler no máximo o tamanho da cópia local.
  private async verifyContent(
    grant: Grant, item: FileContent, expected: string,
  ) {
    const remote = item.sha256Checksum?.toLowerCase() || await checksum(await this.media(grant, item));
    grant.signal.throwIfAborted();
    if (remote !== expected) throw new DriveChangedError();
  }

  private async find(grant: Grant, requestId?: string, rootOnly = false) {
    const filter = requestId
      ? query + " and appProperties has { key='requestId' and value='" + requestKey.parse(requestId) + "' }"
      : query;
    const params = new URLSearchParams({
      q: filter + (rootOnly ? " and 'root' in parents" : ""),
      fields: "nextPageToken,incompleteSearch,files(" + fields + ")",
      spaces: "drive", supportsAllDrives: "true", includeItemsFromAllDrives: "true",
      orderBy: "modifiedTime desc",
      pageSize: "100",
    });
    const result: z.infer<typeof file>[] = [];
    const seen = new Set<string>();
    while (true) {
      const response = await this.request(grant, base + "/files?" + params);
      const page = z
        .object({
          files: z.array(z.unknown()),
          nextPageToken: z.string().optional(),
          incompleteSearch: z.boolean().optional(),
        })
        .parse(await response.json());
      grant.signal.throwIfAborted();
      if (page.incompleteSearch) throw incomplete();
      for (const raw of page.files) {
        const parsed = file.safeParse(raw);
        if (!parsed.success) {
          if (requestId) throw new DriveChangedError();
          continue;
        }
        if (!requestId || parsed.data.appProperties.requestId === requestId) result.push(parsed.data);
      }
      if (!page.nextPageToken) return result;
      if (seen.has(page.nextPageToken)) throw incomplete();
      seen.add(page.nextPageToken);
      params.set("pageToken", page.nextPageToken);
    }
  }

  async list() {
    return (await bounded(this.session(), lookupTime, op => this.find(op))).map(toItem);
  }

  private async info(grant: Grant, id: string) {
    const response = await this.request(grant, base + "/files/" + fileId.parse(id) + "?supportsAllDrives=true&fields=" + fields);
    const metadata = file.safeParse(await response.json());
    grant.signal.throwIfAborted();
    if (!metadata.success || metadata.data.id !== id) throw new DriveChangedError();
    return metadata.data;
  }

  async open(selected: string | DriveItem): Promise<Project> {
    return bounded(this.session(), transferTime, op => this.openProject(op, selected));
  }

  private async openProject(grant: Grant, selected: string | DriveItem): Promise<Project> {
    const metadata = await this.info(grant, typeof selected === "string" ? selected : selected.id);
    const current = toItem(metadata);
    if (typeof selected !== "string" && (selected.version !== current.version ||
      selected.scoreId !== current.scoreId || selected.revision !== current.revision ||
      selected.requestId !== current.requestId)) throw new DriveChangedError();
    if (metadata.size > 8 * 1024 * 1024) throw tooBig();
    const data = await this.media(grant, metadata);
    const result = await readProject(data);
    grant.signal.throwIfAborted();
    if (result.status !== "ok") throw new Error(result.message);
    if (result.project.score.id !== current.scoreId) throw new DriveChangedError();
    return result.project;
  }

  /** Envia a revisão pronta. A reautorização só ocorre em connect(), por gesto do usuário. */
  async saveArtifact(input: DriveArtifact, folder = this.#folder, auto = this.autoExports): Promise<DriveItem> {
    const grant = this.sendingSession();
    const { requestId, scoreId, revision, name, mime } = input;
    const suffix = extensions.get(mime);
    if (!requestKey.safeParse(requestId).success || !identifier.safeParse(scoreId).success ||
        !Number.isSafeInteger(revision) || revision < 0) {
      throw new Error("Identifique o pedido e a revisão da saída.");
    }
    if (!suffix || !name.toLowerCase().endsWith(suffix) ||
        !name.slice(0, -suffix.length).trim() || /[\\/\p{Cc}]/u.test(name)) {
      throw new Error("Confira o nome e o formato do arquivo de saída.");
    }
    if (!(input.bytes instanceof Uint8Array) || !input.bytes.length) {
      throw new Error("O arquivo de saída está vazio.");
    }

    // Capturar antes do primeiro await. Não transferir nem reter o buffer do download local.
    const data = new Uint8Array(input.bytes);
    const digest = await checksum(data);
    grant.signal.throwIfAborted();
    if (folder && !this.#known.has(folder)) throw folderChanged();
    if (!folder && auto) {
      folder = await bounded(grant, transferTime, op => this.automaticDestination(op, "exports", false));
      grant.signal.throwIfAborted();
    }
    let slot = this.#artifacts.get(requestId);
    if (slot && slot.folder?.id !== folder?.id) throw folderChanged();
    if (!slot) {
      slot = { scoreId, revision, name, mime, checksum: digest, folder };
      this.#artifacts.set(requestId, slot);
    }
    if (slot.scoreId !== scoreId || slot.revision !== revision || slot.name !== name ||
        slot.mime !== mime || slot.checksum !== digest) throw new DriveChangedError();
    if (slot.writing) return slot.writing;
    slot.writing = bounded(grant, transferTime, op => this.uploadArtifact(op, requestId, slot, data));
    try {
      const item = await slot.writing;
      grant.signal.throwIfAborted();
      return item;
    } finally {
      delete slot.writing;
    }
  }

  private async findArtifact(grant: Grant, requestId: string, rootOnly = false) {
    const params = new URLSearchParams({
      q: "trashed = false and appProperties has { key='solanoArtifact' and value='1' }" +
         " and appProperties has { key='requestId' and value='" + requestId + "' }" +
         (rootOnly ? " and 'root' in parents" : ""),
      fields: "nextPageToken,incompleteSearch,files(" + fields + ")",
      spaces: "drive", supportsAllDrives: "true", includeItemsFromAllDrives: "true",
      pageSize: "2",
    });
    const seen = new Set<string>();
    const matches: unknown[] = [];
    while (true) {
      const response = await this.request(grant, base + "/files?" + params);
      const page = z.object({
        files: z.array(z.unknown()),
        nextPageToken: z.string().optional(),
        incompleteSearch: z.boolean().optional(),
      }).parse(await response.json());
      grant.signal.throwIfAborted();
      if (page.incompleteSearch || matches.length + page.files.length > 1) throw incomplete();
      matches.push(...page.files);
      if (!page.nextPageToken) return matches;
      if (seen.has(page.nextPageToken)) throw incomplete();
      seen.add(page.nextPageToken);
      params.set("pageToken", page.nextPageToken);
    }
  }

  private async uploadArtifact(
    grant: Grant, requestId: string, slot: ArtifactReservation, data: Uint8Array<ArrayBuffer>,
  ): Promise<DriveItem> {
    const { name, mime, revision, scoreId } = slot;
    const confirm = async (raw: unknown, source: ReceiptSource): Promise<DriveItem> => {
      grant.signal.throwIfAborted();
      const parsed = artifactFile.safeParse(raw);
      if (!parsed.success) throw new DriveChangedError();
      const { id, version, size, appProperties: props, mimeType } = parsed.data;
      if ((slot.id && slot.id !== id) || name !== parsed.data.name || mimeType !== mime ||
          size !== data.length || props.requestId !== requestId || props.revision !== revision ||
          props.scoreId + props.scoreEnd !== scoreId || props.checksum !== slot.checksum) {
        throw new DriveChangedError();
      }
      await this.verifyParent(grant, slot.folder, parsed.data, requestId, "artifact", source);
      await this.verifyContent(grant, parsed.data, slot.checksum);
      slot.id = id;
      return { id, name, version, scoreId, revision, requestId };
    };

    const matches = await this.findArtifact(grant, requestId);
    if (matches.length) return confirm(matches[0], "search");
    await this.verifyFolder(grant, slot.folder);
    if (!slot.id) {
      const ids = await this.request(grant, base + "/files/generateIds?count=1&space=drive&type=files");
      const reserved = z.object({ ids: z.tuple([fileId]) }).parse(await ids.json()).ids[0];
      grant.signal.throwIfAborted();
      slot.id = reserved;
    }
    const appProperties = {
      solanoArtifact: "1",
      checksum: slot.checksum,
      requestId,
      scoreId: scoreId.slice(0, 100),
      revision: String(revision),
      ...(scoreId.length > 100 ? { scoreEnd: scoreId.slice(100) } : {}),
    };
    try {
      const start = await this.request(grant, origin + uploadPath + "?uploadType=resumable&supportsAllDrives=true&fields=" + fields, {
        method: "POST",
        headers: {
          "Content-Type": "application/json; charset=UTF-8",
          "X-Upload-Content-Type": mime,
          "X-Upload-Content-Length": String(data.length),
        },
        body: JSON.stringify({ id: slot.id, name, mimeType: mime, appProperties,
            ...(slot.folder ? { parents: [slot.folder.id] } : {}) }),
      });
      const location = start.headers.get("Location");
      if (!location) throw incomplete();
      const url = new URL(location);
      if (url.origin !== origin || url.pathname !== uploadPath || !url.searchParams.get("upload_id")) {
        throw incomplete();
      }
      const response = await this.request(grant, url.href, {
        method: "PUT",
        headers: { "Content-Type": mime },
        body: data,
      });
      return confirm(await response.json(), "upload");
    } catch (error) {
      if (!(error instanceof AlreadyExists)) throw error;
      // O PUT anterior pode ter sido aceito antes do 401 e ainda não constar da busca.
      const current = await this.request(grant, base + "/files/" + slot.id + "?supportsAllDrives=true&fields=" + fields);
      return confirm(await current.json(), "conflict");
    }
  }

  autoExports = false;
  readonly #autoIds = new RemoteIds();

  async eraseAutoReservations() {
    this.#autoIds.scope(await this.autoKey("owner"));
    this.#autoIds.erase();
  }

  private async autoKey(...segments: string[]) {
    return checksum(new TextEncoder().encode(JSON.stringify([this.#googleId, ...segments])));
  }

  private async automaticDestination(grant: Grant, category: DriveCategory, trusted: boolean) {
    const send = (url: string, init?: RequestInit) => this.request(grant, url, init);
    if (trusted) this.#autoIds.scope(await this.autoKey("owner"));
    const make = async (key: string, name: string, parent: string) => ensureFolder(
      send, this.#autoIds, trusted, await this.autoKey("folder", key), name, parent,
      e => e instanceof Missing, e => e instanceof AlreadyExists,
    );
    const prepare = async () => {
      const root = z.object({id:fileId}).parse(await (await send(base + "/files/root?fields=id")).json());
      const app = await make("home", "SolanoMusic", root.id);
      const result = await make(category, categories[category], app.id);
      grant.signal.throwIfAborted();
      this.#known.add(result);
      return result;
    };
    return globalThis.navigator?.locks
      ? navigator.locks.request("solano:auto-folders", {signal:grant.signal}, prepare) : prepare();
  }

  async autoFolder(category: DriveCategory, trusted = false) {
    return bounded(this.sendingSession(), transferTime, op => this.automaticDestination(op, category, trusted));
  }

  async autosave(
    project: Project, revision: number, requestId: string, previous?: DriveItem,
    category: Exclude<DriveCategory, "exports"> = "scores", signal?: AbortSignal,
    copyId = "original", trusted = false, destination: DriveFolder | null = this.#folder,
  ): Promise<DriveItem> {
    const grant = this.sendingSession();
    if (!Number.isSafeInteger(revision) || revision < 1 || !requestKey.safeParse(requestId).success)
      throw new Error("Confirme a revisão antes de sincronizar.");
    const {id:scoreId, title} = project.score;
    const data = await writeProject(project);
    const digest = await checksum(data);
    const key = await this.autoKey("score", scoreId, copyId);
    if (trusted) this.#autoIds.scope(await this.autoKey("owner"));
    const parent = signal ? AbortSignal.any([signal, grant.signal]) : grant.signal;
    return bounded(grant, transferTime, async op => {
      const send = (url: string, init?: RequestInit) => this.request(op, url, init);
      const sync = async () => {
        const folder = destination
          ? await this.readFolder(op, fileId.parse(destination.id))
          : await this.automaticDestination(op, category, trusted);
        if (destination && folder.name !== destination.name) throw new DriveChangedError("folder");
        const stored = this.#autoIds.get(key, trusted);
        if (previous && (previous.scoreId !== scoreId || (stored && stored.id !== previous.id)))
          throw new DriveChangedError();
        const match = previous?.id ?? stored?.id ?? await lookup(send, key);
        const id = match ? fileId.parse(match) : await this.#autoIds.reserve(key, trusted, send);
        const read = () => send(base + "/files/" + id + "?supportsAllDrives=true&fields=" + fields);
        const validate = (raw: unknown) => {
          const parsed = file.extend({appProperties:file.shape.appProperties.extend({
            solanoAuto:z.literal(key),
          })}).safeParse(raw);
          if (!parsed.success || parsed.data.id !== id || toItem(parsed.data).scoreId !== scoreId)
            throw new DriveChangedError();
          if (parsed.data.parents?.length !== 1 || parsed.data.parents[0] !== folder.id)
            throw new DriveChangedError("folder");
          return parsed.data;
        };
        const confirm = async (metadata: z.infer<typeof file>) => {
          if (metadata.appProperties.checksum !== digest || metadata.appProperties.revision !== revision ||
              metadata.size !== data.length) throw new DriveChangedError();
          await this.verifyContent(op, metadata, digest);
          op.signal.throwIfAborted();
          this.#autoIds.keep(key, trusted, id, true);
          return toItem(metadata);
        };
        let existing: Response | undefined;
        if (match) {
          try { existing = await read(); }
          catch (error) {
            if (!(error instanceof Missing)) throw error;
            if (previous || !stored || stored.confirmed) throw new DriveChangedError();
          }
        }
        const headers = new Headers();
        if (existing) {
          const current = validate(await existing.json());
          if (current.appProperties.revision === revision) return confirm(current);
          if (!previous || previous.version !== current.version || previous.revision !== current.appProperties.revision ||
              current.appProperties.revision > revision || previous.requestId !== current.appProperties.requestId)
            throw new DriveChangedError();
          await this.verifyContent(op, current, current.appProperties.checksum);
          const etag = existing.headers.get("ETag");
          if (!etag || !/^"[^"]+"$/.test(etag)) throw new DriveChangedError();
          headers.set("If-Match", etag);
        }
        const name = copyName(title, revision, 1).replace(/ · r\d+\.solano$/, ".solano");
        const metadata = {
          name, mimeType:mime, ...(!existing ? {id, parents:[folder.id]} : {}),
          appProperties:{solano:"1", solanoAuto:key, checksum:digest, requestId, revision:String(revision),
            scoreId:scoreId.slice(0,100), ...(scoreId.length > 100 ? {scoreEnd:scoreId.slice(100)} : {})},
        };
        const boundary = "solano-" + crypto.randomUUID();
        headers.set("Content-Type", "multipart/related; boundary=" + boundary);
        const body = new Blob([
          "--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n",
          JSON.stringify(metadata), "\r\n--" + boundary + "\r\nContent-Type: " + mime + "\r\n\r\n",
          new Uint8Array(data), "\r\n--" + boundary + "--\r\n",
        ]);
        const url = origin + uploadPath + (existing ? "/" + id : "") +
          "?uploadType=multipart&supportsAllDrives=true&fields=" + fields;
        let reply: Response;
        try { reply = await send(url, {method:existing ? "PATCH" : "POST", headers, body}); }
        catch (error) {
          if (error instanceof Missing) throw new DriveChangedError();
          if (!(error instanceof AlreadyExists)) throw error;
          reply = await read();
        }
        return confirm(validate(await reply.json()));
      };
      return globalThis.navigator?.locks
        ? navigator.locks.request("solano:auto-file:" + key, {signal:op.signal}, sync) : sync();
    }, parent);
  }

  async save(
    project: Project,
    revision: number,
    requestId: string,
    previous?: DriveItem,
    folder = this.#folder,
  ): Promise<DriveItem> {
    const grant = this.sendingSession();
    if (!Number.isSafeInteger(revision) || revision < 1 || !requestKey.safeParse(requestId).success) {
      throw new Error("Confirme uma revisão na conta antes de salvar no Drive.");
    }
    // Serializar a revisão recebida antes de qualquer consulta. O mesmo pedido
    // só vale para os mesmos bytes, inclusive após desconectar e entrar de novo.
    const { id: scoreId, title } = project.score;
    const data = await writeProject(project);
    const digest = await checksum(data);
    grant.signal.throwIfAborted();
    // Um pedido novo para a mesma revisão ganha outro nome. Repetir o pedido
    // que ficou sem recibo conserva o nome e a reserva da primeira tentativa.
    if (folder && !this.#known.has(folder)) throw folderChanged();
    const slot: ProjectReservation = this.#reservations.get(requestId) ?? {
      scoreId, revision, checksum: digest,
      ordinal: this.nextCopy(scoreId, revision), folder,
    };
    if (slot.folder?.id !== folder?.id) throw folderChanged();
    if (slot.scoreId !== scoreId || slot.revision !== revision) throw incomplete();
    if (slot.checksum !== digest) throw new DriveChangedError();
    if (slot.writing) return slot.writing;
    this.#reservations.set(requestId, slot);
    slot.writing = bounded(grant, transferTime, op => this.upload(op, data, title, requestId, slot, previous));
    try {
      const item = await slot.writing;
      grant.signal.throwIfAborted();
      return item;
    } finally {
      delete slot.writing;
    }
  }

  private async upload(
    grant: Grant,
    data: Uint8Array,
    title: string,
    requestId: string,
    slot: ProjectReservation,
    previous?: DriveItem,
  ) {
    const { scoreId, revision } = slot;
    const confirm = async (metadata: z.infer<typeof file>, source: ReceiptSource) => {
      grant.signal.throwIfAborted();
      const item = toItem(metadata);
      if ((slot.id && item.id !== slot.id) || item.scoreId !== scoreId ||
          item.revision !== revision || item.requestId !== requestId ||
          metadata.size !== data.byteLength || metadata.appProperties.checksum !== slot.checksum)
        throw new DriveChangedError();
      await this.verifyParent(grant, slot.folder, metadata, requestId, "project", source);
      await this.verifyContent(grant, metadata, slot.checksum);
      slot.id = item.id;
      return item;
    };
    // Uma nova cópia autorizada já tem reserva própria. Ao retomar seu envio,
    // conferir essa reserva mesmo que a cópia anterior continue modificada.
    if (previous && (!slot.id || slot.id === previous.id)) {
      try {
        const current = toItem(await this.info(grant, previous.id));
        if (current.version !== previous.version || current.scoreId !== scoreId)
          throw new DriveChangedError();
      } catch (error) {
        if (error instanceof Missing) throw new DriveChangedError();
        throw error;
      }
    }

    const matches = await this.find(grant, requestId);
    if (matches.length > 1) throw incomplete();
    if (matches[0]) return confirm(matches[0], "search");
    await this.verifyFolder(grant, slot.folder);

    // Uma busca vazia pode ocorrer antes de o Drive indexar o arquivo. Reutilizar o
    // ID reservado também nessa janela impede uma segunda criação após falha de rede.
    if (!slot.id) {
      const ids = await this.request(grant, base + "/files/generateIds?count=1&space=drive&type=files");
      const reserved = z.object({ ids: z.tuple([fileId]) }).parse(await ids.json()).ids[0];
      grant.signal.throwIfAborted();
      slot.id = reserved;
    }
    const name = copyName(title, revision, slot.ordinal);
    // Cada propriedade admite 124 bytes incluindo a chave. IDs do modelo têm até 128 caracteres ASCII.
    const appProperties = {
      solano: "1",
      checksum: slot.checksum,
      requestId,
      scoreId: scoreId.slice(0, 100),
      revision: String(revision),
      ...(scoreId.length > 100 ? { scoreEnd: scoreId.slice(100) } : {}),
    };
    try {
      const start = await this.request(
        grant,
        origin + uploadPath + "?uploadType=resumable&supportsAllDrives=true&fields=" + fields,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json; charset=UTF-8",
            "X-Upload-Content-Type": mime,
            "X-Upload-Content-Length": String(data.byteLength),
          },
          body: JSON.stringify({ id: slot.id, name, mimeType: mime, appProperties,
            ...(slot.folder ? { parents: [slot.folder.id] } : {}) }),
        },
      );
      const location = start.headers.get("Location");
      if (!location) throw incomplete();
      const url = new URL(location);
      if (url.origin !== origin || url.pathname !== uploadPath || !url.searchParams.has("upload_id"))
        throw incomplete();
      const uploaded = await this.request(grant, url.href, {
        method: "PUT",
        headers: { "Content-Type": mime },
        body: new Uint8Array(data),
      });
      const result = file.safeParse(await uploaded.json());
      if (!result.success) throw new DriveChangedError();
      return confirm(result.data, "upload");
    } catch (error) {
      if (!(error instanceof AlreadyExists)) throw error;
      return confirm(await this.info(grant, slot.id), "conflict");
    }
  }
}
