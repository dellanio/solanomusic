export type PickerConfig = Readonly<{ key: string; appId: string }>;
export type DriveFolder = Readonly<{ id: string; name: string }>;
export const folderMime = "application/vnd.google-apps.folder";

type View = {
  setIncludeFolders(enabled: boolean): View;
  setSelectFolderEnabled(enabled: boolean): View;
  setMimeTypes(value: string): View;
};
type Response = { action?: string; docs?: { id?: string; mimeType?: string }[] };
type Picker = { setVisible(visible: boolean): void; dispose(): void };
type Builder = {
  addView(view: View): Builder;
  setDeveloperKey(key: string): Builder;
  setAppId(id: string): Builder;
  setOAuthToken(token: string): Builder;
  setTitle(text: string): Builder;
  setLocale(locale: string): Builder;
  setCallback(callback: (result: Response) => void): Builder;
  build(): Picker;
};
type PickerApi = {
  ViewId: { FOLDERS: string };
  Action: { PICKED: string; CANCEL: string; ERROR: string };
  PickerBuilder: new () => Builder;
  DocsView: new (id: string) => View;
};
type Scripts = {
  google?: { picker?: PickerApi };
  gapi?: { load(name: string, options: { callback(): void; onerror(): void; timeout: number; ontimeout(): void }): void };
};
const scripts = globalThis as Scripts;
const problem = () => new Error("Não foi possível abrir o seletor de pastas do Google. Use Meu Drive ou tente novamente.");
let loading: Promise<PickerApi> | undefined;

function sdk() {
  if (scripts.google?.picker) return Promise.resolve(scripts.google.picker);
  if (loading) return loading;
  loading = new Promise<PickerApi>((resolve, reject) => {
    const script = document.createElement("script");
    const deadline = setTimeout(fail, 15_000);
    function fail() {
      clearTimeout(deadline);
      script.remove();
      reject(problem());
    }
    function start() {
      try {
        scripts.gapi!.load("picker", {
          callback() {
            clearTimeout(deadline);
            if (scripts.google?.picker) resolve(scripts.google.picker);
            else fail();
          },
          onerror: fail, timeout: 12_000, ontimeout: fail,
        });
      } catch { fail(); }
    }
    if (scripts.gapi) start();
    else {
      script.src = "https://apis.google.com/js/api.js";
      script.async = true;
      script.referrerPolicy = "origin";
      script.onload = start;
      script.onerror = fail;
      document.head.appendChild(script);
    }
  }).finally(() => { loading = undefined; });
  return loading;
}

// O SDK monta seu próprio diálogo fora da árvore React. Enquanto ele estiver
// aberto, a janela modal nativa tornaria o seletor externo inacessível.
function pauseEditor() {
  if (typeof document === "undefined") return () => {};
  const modal = document.querySelector<HTMLDialogElement>("#root dialog[open]");
  const root = document.getElementById("root");
  if (!modal || !root) return () => {};
  const wasInert = root.inert;
  const position = modal.scrollTop;
  modal.close();
  root.inert = true;
  return () => {
    root.inert = wasInert;
    if (modal.isConnected && !modal.open) {
      modal.showModal();
      modal.scrollTop = position;
    }
  };
}

export function selectFolder(config: PickerConfig, getToken: () => string, signal: AbortSignal) {
  signal.throwIfAborted();
  return new Promise<string | null>((resolve, reject) => {
    let picker: Picker | undefined;
    let restore = () => {};
    let done = false;
    function finish(value: string | null, error?: Error) {
      if (done) return;
      done = true;
      signal.removeEventListener("abort", cancel);
      if (typeof document !== "undefined") document.removeEventListener("keydown", escape, true);
      clearTimeout(timer);
      try { picker?.dispose(); } catch { /* O SDK pode ter fechado o próprio diálogo. */ }
      restore();
      if (error) reject(error); else resolve(value);
    }
    function cancel() { finish(null, new Error("Seleção de pasta cancelada.")); }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      finish(null);
    }
    const timer = setTimeout(() => finish(null, problem()), 180_000);
    signal.addEventListener("abort", cancel, { once: true });
    void sdk().then(api => {
      if (done) return;
      let token: string;
      try { token = getToken(); } catch { finish(null, new Error("Conecte o Drive novamente para escolher a pasta.")); return; }
      const view = new api.DocsView(api.ViewId.FOLDERS)
        .setIncludeFolders(true).setSelectFolderEnabled(true).setMimeTypes(folderMime);
      const builder = new api.PickerBuilder()
        .addView(view).setDeveloperKey(config.key).setAppId(config.appId)
        .setOAuthToken(token).setLocale("pt-BR").setTitle("Escolher pasta de destino")
        .setCallback(result => {
          if (done) return;
          if (result?.action === api.Action.CANCEL) return finish(null);
          if (result?.action === api.Action.ERROR) return finish(null, problem());
          if (result?.action !== api.Action.PICKED) return;
          const choice = result.docs?.[0];
          if (result.docs?.length !== 1 || !choice || typeof choice.id !== "string" ||
              !/^[A-Za-z0-9_-]{1,256}$/.test(choice.id) || (choice.mimeType && choice.mimeType !== folderMime))
            return finish(null, new Error("Escolha uma pasta válida do Drive."));
          finish(choice.id);
        });
      restore = pauseEditor();
      if (typeof document !== "undefined") document.addEventListener("keydown", escape, true);
      picker = builder.build();
      if (!done) picker.setVisible(true);
      else picker.dispose();
    }).catch(() => finish(null, problem()));
  });
}
