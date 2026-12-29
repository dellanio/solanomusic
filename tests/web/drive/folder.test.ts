import { afterEach, expect, test, vi } from "vitest";
import { unzipSync } from "fflate";
import { readProject, writeProject } from "../../../src/core/archive";
import { DriveChangedError, DriveClient, type DriveArtifact } from "../../../src/web/drive";
import { createScore } from "../../../src/web/music";

const mime = "application/vnd.google-apps.folder";
const scope = "https://www.googleapis.com/auth/drive.file";
const email = "conta@example.test";
const config = { key: "chave-sintetica", appId: "1234567890" };
const Client = DriveClient;
const project = createScore("Aula", "flute", 1);
const output = (op: string): DriveArtifact => ({
  scoreId: project.score.id, name: "Aula r4.mid", revision: 4,
  mime: "audio/midi", bytes: Uint8Array.of(77, 84, 104, 100), requestId: op,
});
type Metadata = {
  id: string; mimeType: string; name: string; parents?: string[]; version?: string; appProperties: Record<string, string>;
};
type Options = {
  scope: string; include_granted_scopes: boolean; callback(data: unknown): void;
};
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function services() {
  const events: string[] = [];
  const created: Metadata[] = [];
  const uploaded: Uint8Array[] = [];
  const saved = new Map<string, Metadata>();
  const state = {
    action: "picked", id: "ensaio", type: mime, writable: true, trashed: false, response: 200,
    holdReceipt: false, releaseReceipt: () => {}, receiptSignal: undefined as AbortSignal | undefined,
    hideGlobal: false, root: "ok", rename: false, lose: false, move: false, hold: false, close: 0, account: email, consent: 0,
  };
  let reply: (data: unknown) => void;
  const choose = () => reply({ action: state.action, docs: [{ id: state.id, name: "Nome não verificado", mimeType: mime }] });
  class View {
    constructor(id: string) { events.push("view " + id); }
    setIncludeFolders(value: boolean) { events.push("include " + value); return this; }
    setSelectFolderEnabled(value: boolean) { events.push("select " + value); return this; }
    setMimeTypes(value: string) { events.push(value); return this; }
  }
  class Builder {
    addView() { return this; }
    setDeveloperKey(key: string) { events.push("key " + (key === config.key)); return this; }
    setAppId(project: string) { events.push("app " + (project === config.appId)); return this; }
    setOAuthToken(value: string) { events.push("token " + (value === "acesso-" + state.consent)); return this; }
    setTitle() { return this; }
    setLocale() { return this; }
    setCallback(callback: typeof reply) { reply = callback; return this; }
    build() {
      return {
        setVisible(visible: boolean) {
          if (!visible) return;
          events.push("visible");
          if (!state.hold) queueMicrotask(choose);
        },
        dispose() { state.close++; },
      };
    }
  }
  vi.stubGlobal("google", {
    accounts: { oauth2: { initTokenClient(options: Options) {
      return { requestAccessToken() {
        events.push(options.scope, "includeScopes " + options.include_granted_scopes);
        options.callback({ access_token: "acesso-" + ++state.consent, expires_in: 300, scope: options.scope });
      } };
    } } },
    picker: {
      DocsView: View, PickerBuilder: Builder, ViewId: { FOLDERS: "folders" },
      Action: { PICKED: "picked", CANCEL: "cancel", ERROR: "error" },
    },
  });
  let next = 0;
  let pending: Metadata;
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    expect(request.headers.get("Authorization")).toBe("Bearer acesso-" + state.consent);
    const url = new URL(request.url);
    if (url.pathname.endsWith("/about")) return Response.json({ user: { emailAddress: state.account } });
    if (url.pathname.endsWith("/generateIds")) return Response.json({ ids: ["item-" + ++next] });
    if (request.method === "POST") {
      pending = await request.json() as Metadata;
      if (saved.has(pending.id)) return new Response(null, { status: 409 });
      created.push(pending);
      return new Response(null, { headers: { Location: url.origin + url.pathname + "?upload_id=controle" } });
    }
    if (request.method === "PUT") {
      const bytes = new Uint8Array(await request.arrayBuffer());
      uploaded.push(bytes);
      const meta = { ...pending, version: "1", sha256Checksum: pending.appProperties.checksum, size: bytes.length,
        ...(state.move ? { parents: ["mudou"] } : {}) };
      saved.set(meta.id, meta);
      if (state.holdReceipt) {
        state.receiptSignal = request.signal;
        await new Promise<void>(resolve => { state.releaseReceipt = resolve; });
        return new Response(null, { status: 401 });
      }
      return state.lose ? new Response(null, { status: 401 }) : Response.json(meta);
    }
    if (url.pathname.endsWith("/files")) {
      const key = /key='requestId' and value='([^']+)'/.exec(url.searchParams.get("q") ?? "")?.[1];
      const root = url.searchParams.get("q")?.includes("'root' in parents");
      events.push((root ? "root " : "find ") + key);
      const list = [...saved.values()].filter(x => x.appProperties.requestId === key);
      if (!root) return Response.json({ files: state.hideGlobal ? [] : list });
      if (state.root === "atrasada") return Response.json({ files: [] });
      const files = list.filter(x => !x.parents || x.parents[0] === "raiz-da-conta");
      if (state.root === "página" && !url.searchParams.get("pageToken"))
        return Response.json({ files: [], nextPageToken: "mais" });
      if (state.root === "mudou") return Response.json({ files: files.map(f => ({...f, version:"3"})) });
      if (state.root === "outro") return Response.json({ files: files.map(f => ({...f, id:"outro"})) });
      if (state.root === "duplicado") return Response.json({ files: files.concat(files) });
      return Response.json({ files, incompleteSearch: state.root === "parcial" });
    }
    const id = url.pathname.split("/").at(-1)!;
    if (saved.has(id)) return Response.json(saved.get(id));
    events.push("folder " + id);
    expect(url.searchParams.get("fields")).toContain("canAddChildren");
    if (state.response !== 200) return Response.json({ error: { message: "detalhes privados" } }, { status: state.response });
    return Response.json({ id, name: (state.rename ? "Alterada " : "Pasta ") + id, mimeType: state.type,
      trashed: state.trashed, capabilities: { canAddChildren: state.writable } });
  });
  const drive = new Client("cliente", "uid-1", email, config);
  await drive.connect();
  return { drive, state, choose, events, created, saved, uploaded };
}

test("SM-29 · Picker usa drive.file e só exibe o nome confirmado pela API", async () => {
  const { drive, events, state } = await services();
  expect(drive.folder).toBeNull();
  expect(events).toEqual([scope, "includeScopes false"]);
  expect(await drive.pickFolder()).toEqual({ id: "ensaio", name: "Pasta ensaio" });
  expect(events).toEqual(expect.arrayContaining([
    "view folders", "include true", "select true", mime, "token true", "app true", "key true", "folder ensaio",
  ]));
  expect(state.close).toBe(1);
  expect(Object.isFrozen(drive.folder)).toBe(true);
  expect(JSON.stringify(drive)).not.toMatch(/acesso-|Pasta ensaio|uid-1|chave-sintetica/);
  state.action = "cancel";
  expect(await drive.pickFolder()).toBeNull();
  expect(drive.folder?.id).toBe("ensaio");
  expect(state.close).toBe(2);
  drive.useRoot();
  expect(drive.folder).toBeNull();
});

test.each(["projeto", "exportação"])("SM-30 e 56 · %s confirma a pasta, preserva a raiz e isola os metadados", async kind => {
  const { drive, created, events } = await services();
  const send = (op: string) => kind === "projeto" ? drive.save(project, 4, op) : drive.saveArtifact(output(op));
  await send("raiz");
  expect(created[0]).not.toHaveProperty("parents");
  await drive.pickFolder();
  const result = await send("destino");
  expect(result.revision).toBe(4);
  expect(created[1]?.parents).toEqual(["ensaio"]);
  expect(events.filter(e => e === "folder ensaio")).toHaveLength(2);
  expect(JSON.stringify(created[1]?.appProperties)).not.toMatch(/ensaio|acesso-/);
  expect(new TextDecoder().decode(await writeProject(project))).not.toMatch(/Pasta ensaio|acesso-/);
  await expect(send("raiz")).rejects.toThrow(/pasta|destino/i);
  drive.useRoot();
  await expect(send("destino")).rejects.toThrow(/pasta|destino/i);
  expect(created).toHaveLength(2);
});

test.each(["sem permissão", "renomeada", "lixeira", "atalho", "ausente"])(
  "SM-31 · revalidar pasta %s imediatamente antes de gravar", async fault => {
    const { drive, state, created } = await services();
    await drive.pickFolder();
    if (fault === "sem permissão") state.writable = false;
    if (fault === "renomeada") state.rename = true;
    if (fault === "lixeira") state.trashed = true;
    if (fault === "atalho") state.type = "application/vnd.google-apps.shortcut";
    if (fault === "ausente") state.response = 404;
    await expect(drive.save(project, 4, "obra")).rejects.toThrow(/pasta/i);
    await expect(drive.saveArtifact(output("arquivo"))).rejects.toThrow(/pasta/i);
    expect(created).toEqual([]);
  },
);

test("SM-32 · a confirmação perdida usa a reserva inicial, sem reenviar a outra pasta", async () => {
  const { drive, state, created, saved } = await services();
  const initial = await drive.pickFolder();
  state.lose = true;
  await expect(drive.saveArtifact(output("pedido"))).rejects.toThrow(/expir/i);
  await drive.connect();
  state.id = "posterior";
  await drive.pickFolder();
  await expect(drive.saveArtifact(output("pedido"))).rejects.toThrow(/destino|pasta/i);
  expect((await drive.saveArtifact(output("pedido"), initial)).id).toBe("item-1");
  saved.get("item-1")!.parents = ["outra"];
  await expect(drive.saveArtifact(output("pedido"), initial)).rejects.toThrow(/pasta|mudou/i);
  expect(created).toHaveLength(1);
});

test("SM-29 · cancelar ou desconectar ignora callbacks tardios e invalida a seleção da conta anterior", async () => {
  const { drive, state, choose, created, events } = await services();
  const first = await drive.pickFolder();
  state.hold = true;
  state.id = "outra";
  const stop = new AbortController();
  const waiting = drive.pickFolder(stop.signal);
  await vi.waitFor(() => expect(events.filter(e => e === "visible")).toHaveLength(2));
  stop.abort();
  await expect(waiting).rejects.toThrow();
  choose();
  expect(drive.folder).toBe(first);
  const last = drive.pickFolder();
  await vi.waitFor(() => expect(events.filter(e => e === "visible")).toHaveLength(3));
  drive.disconnect();
  await expect(last).rejects.toThrow();
  choose();
  expect(state.close).toBe(3);
  expect(drive.folder).toBeNull();
  await drive.connect();
  await expect(drive.saveArtifact(output("antigo"), first)).rejects.toThrow(/pasta|conta/i);
  const other = new Client("cliente", "uid-2", email, config);
  await other.connect();
  await expect(other.saveArtifact(output("alheio"), first)).rejects.toThrow(/pasta|conta/i);
  expect(created).toHaveLength(0);
});

test("SM-29 · seleção inválida e escopo expirado não substituem o destino nem expõem mensagens", async () => {
  const { drive, state, events } = await services();
  state.id = "../outra";
  await expect(drive.pickFolder()).rejects.toThrow(/pasta/i);
  expect(events.some(e => e.startsWith("folder "))).toBe(false);
  state.id = "pasta";
  state.response = 403;
  await expect(drive.pickFolder()).rejects.toThrow(/negou|permissão/i);
  state.response = 401;
  await expect(drive.pickFolder()).rejects.toThrow(/expir/i);
  expect(drive.connected).toBe(false);
  expect(drive.folder).toBeNull();
  state.account = "outra@example.test";
  await expect(drive.connect()).rejects.toThrow(/mesma conta/i);
});

test("SM-30/56 · um seletor pendente bloqueia o envio à pasta antiga e à raiz", async () => {
  const { drive, state, events, created } = await services();
  state.hold = true;
  for (const n of [1, 2]) {
    const control = new AbortController();
    const choosing = drive.pickFolder(control.signal);
    try {
      await vi.waitFor(() => expect(events.filter(item => item === "visible")).toHaveLength(n * 2 - 1));
      await expect(drive.save(project, 4, "obra-" + n)).rejects.toThrow(/escolha|seleção/i);
      await expect(drive.saveArtifact(output("saida-" + n))).rejects.toThrow(/escolha|seleção/i);
    } finally {
      control.abort();
      await expect(choosing).rejects.toThrow();
    }
    state.hold = false;
    await drive.pickFolder();
    state.hold = true;
  }
  expect(created).toHaveLength(0);
});

test("SM-29 · ausência de configuração e retorno tardio do SDK conservam Meu Drive", async () => {
  const { drive, events } = await services();
  const without = new Client("cliente", "uid-1", email);
  await without.connect();
  expect(without.canPickFolder).toBe(false);
  await expect(without.pickFolder()).rejects.toThrow(/configurado/);
  expect(events).not.toContain("visible");
  const provider = (globalThis as unknown as { google: { picker?: unknown } }).google;
  const sdk = provider.picker;
  delete provider.picker;
  let callback: (() => void) | undefined;
  vi.stubGlobal("document", { createElement: () => ({ remove() {} }), removeEventListener() {} });
  vi.stubGlobal("gapi", { load(_name: string, options: { callback(): void }) { callback = options.callback; } });
  const pending = drive.pickFolder();
  drive.disconnect();
  await expect(pending).rejects.toThrow();
  provider.picker = sdk;
  callback!();
  await new Promise<void>(resolve => setTimeout(resolve, 0));
  expect(events).not.toContain("visible");
  expect(drive.folder).toBeNull();
});

test("SM-32 · um recibo que aponta para outra pasta não confirma nem projeto nem exportação", async () => {
  const { drive, state, created } = await services();
  await drive.pickFolder();
  state.move = true;
  const copy = drive.save(project, 4, "movido");
  await expect(copy).rejects.toBeInstanceOf(DriveChangedError);
  await expect(copy).rejects.toThrow(/pasta/);
  await expect(drive.saveArtifact(output("movida"))).rejects.toThrow(/pasta/);
  expect(created).toHaveLength(2);
});

test("SM-31 · uma cópia movida exige outro pedido explícito sem repetir o envio original", async () => {
  const { drive, created, saved } = await services();
  await drive.pickFolder();
  const first = await drive.save(project, 4, "original");
  saved.get(first.id)!.parents = ["mudou"];
  await expect(drive.save(project, 4, "original", first)).rejects.toBeInstanceOf(DriveChangedError);
  expect(created).toHaveLength(1);
  const second = await drive.save(project, 4, "outra");
  expect(second.id).not.toBe(first.id);
  expect(second.name).toContain("cópia 2");
  expect(saved.get(first.id)?.parents).toEqual(["mudou"]);
  expect(saved.get(second.id)?.parents).toEqual(["ensaio"]);
  expect(created).toHaveLength(2);
});

test("SM-30 · o manifesto da r18 mantém partes e perfis sem autorização ou endereço de envio", async () => {
  const { drive, uploaded } = await services();
  const p = createScore("Ensaio", ["flute", "clarinet", "piano", "kit"], 2);
  p.score.revision = 18;
  await drive.pickFolder();
  const item = await drive.save(p, 18, "copia-da-aula");
  expect(item).toMatchObject({ scoreId: p.score.id, revision: 18 });
  expect(item.name).toContain("r18.solano");
  expect(uploaded).toHaveLength(1);
  const bytes = uploaded[0]!;
  const entries = unzipSync(bytes);
  expect(Object.keys(entries).sort()).toEqual(["instruments.json", "layouts.json", "manifest.json", "score.json"]);
  const manifest = JSON.parse(new TextDecoder().decode(entries["manifest.json"]));
  expect(Object.keys(manifest.files).sort()).toEqual(["instruments.json", "layouts.json", "score.json"]);
  for (const value of Object.values(entries)) {
    expect(new TextDecoder().decode(value)).not.toMatch(
      /acesso-1|cliente-de-controle|copia-da-aula|Pasta ensaio|conta@example|chave-sintetica|https?:|upload_id/i,
    );
  }
  expect(await readProject(bytes)).toEqual({ status: "ok", project: p });
});

for (const kind of ["projeto","exportação"]) {
  test.each([false,true])("SM-33 · " + kind + " movido da raiz após 401, busca global atrasada %s", async hidden => {
    const {drive,state,created,uploaded,saved,events} = await services();
    const send = () => kind === "projeto" ? drive.save(project,4,"perdido") : drive.saveArtifact(output("perdido"));
    state.lose = true;
    await expect(send()).rejects.toThrow(/expirou/);
    const file = saved.get("item-1")!;
    file.parents = ["nova-pasta"];
    file.version = "2";
    state.hideGlobal = hidden;
    await drive.connect();
    if (hidden) {
      await expect(send()).rejects.toThrow(/confirmar/);
      state.hideGlobal = false;
    }
    await expect(send()).rejects.toBeInstanceOf(DriveChangedError);
    expect(file.parents).toEqual(["nova-pasta"]);
    expect(events).toContain("root perdido");
    file.parents = ["raiz-da-conta"];
    file.version = "3";
    state.root = "página";
    await expect(send()).resolves.toMatchObject({id:"item-1",version:"3"});
    expect(created).toHaveLength(1);
    expect(uploaded).toHaveLength(1);
  });

  test("SM-32 · " + kind + " aguarda a indexação após 409 sem oferecer uma cópia extra", async () => {
    const { drive, state, created, uploaded, events } = await services();
    const send = () => kind === "projeto" ? drive.save(project, 4, "atraso") : drive.saveArtifact(output("atraso"));
    state.lose = true;
    await expect(send()).rejects.toThrow(/expirou/);
    state.hideGlobal = true;
    state.root = "atrasada";
    await drive.connect();
    await expect(send()).rejects.toThrow(/confirmar/);
    expect(events).toContain("root atraso");
    state.hideGlobal = false;
    state.root = "ok";
    await expect(send()).resolves.toMatchObject({ id: "item-1", version: "1" });
    expect(created).toHaveLength(1);
    expect(uploaded).toHaveLength(1);
  });

  test.each(["parcial","outro","duplicado","mudou"])(
    "SM-32 · " + kind + " sem recibo se a conferência da raiz for %s", async fault => {
      const {drive,state,uploaded} = await services();
      const send = () => kind === "projeto" ? drive.save(project,4,"duvida") : drive.saveArtifact(output("duvida"));
      const first = await send();
      state.root = fault;
      await expect(send()).rejects.toThrow(/mudou|confirmar|pasta/);
      state.root = "ok";
      expect(await send()).toEqual(first);
      expect(uploaded).toHaveLength(1);
    },
  );
}

test.each(["projeto", "exportação"])("SM-32/56 · %s sem recibo libera a tela e conserva o pedido", async kind => {
  const { drive, state, uploaded, created } = await services();
  const folder = await drive.pickFolder();
  const send = () => kind === "projeto" ? drive.save(project, 4, "lento") : drive.saveArtifact(output("lento"));
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  state.holdReceipt = true;
  const failure = vi.fn();
  void send().catch(failure);
  await vi.waitFor(() => expect(state.receiptSignal).toBeDefined());
  await vi.advanceTimersByTimeAsync(180_000);
  expect(failure).toHaveBeenCalledOnce();
  expect(failure.mock.calls[0]?.[0].message).toMatch(/demorou.*novamente/i);
  expect(state.receiptSignal?.aborted).toBe(true);
  expect(drive.folder).toBe(folder);
  state.holdReceipt = false;
  await expect(send()).resolves.toMatchObject({ id: "item-1" });
  state.releaseReceipt();
  await vi.advanceTimersByTimeAsync(0);
  expect(drive.connected).toBe(true);
  expect(created).toHaveLength(1);
  expect(uploaded).toHaveLength(1);
  expect(vi.getTimerCount()).toBe(0);
});
