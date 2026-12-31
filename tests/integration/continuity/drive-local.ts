type Consent = {
  scope: string;
  login_hint: string;
  include_granted_scopes: boolean;
  callback(result: { error: string } | { access_token: string; expires_in: number; scope: string }): void;
};
type Copy = {
  id: string;
  name: string;
  mimeType: string;
  parents?: string[];
  version?: string;
  appProperties: { solanoAuto?: string; revision: string; requestId: string; scoreId: string; checksum: string };
};
type Audit = {
  scopes: string[];
  gestures: boolean[];
  actions: string[];
  saved: Record<string, number[]>;
  names: Record<string, string>;
  parents: Record<string, string[]>;
  pauseConsent?: boolean;
  delayedIndex?: boolean;
  pauseFolder?: boolean;
  validating?: boolean;
  omitChecksum?: boolean;
  externalEdit?: boolean;
};
declare global {
  interface Window { driveTest: Audit }
}

// A função inteira roda isolada na página, antes de o editor ser carregado.
// O Drive de controle aceita o PUT e interrompe a resposta antes da confirmação.
export function localDrive() {
  const audit: Audit = { scopes: [], gestures: [], actions: [], saved: {}, names: {}, parents: {} };
  window.driveTest = audit;
  const oauth2 = {
    initTokenClient(options: Consent) {
      return {
        requestAccessToken() {
          audit.gestures.push(navigator.userActivation.isActive);
          audit.scopes.push(options.scope);
          if (audit.pauseConsent) {
            window.addEventListener("autorizar-tarde", () => options.callback({
              access_token: "local-atrasado", expires_in: 300, scope: options.scope,
            }), { once: true });
            return;
          }
          const wrongIdentity = options.login_hint !== sessionStorage.getItem("solano-teste");
          if (options.include_granted_scopes || wrongIdentity || audit.scopes.length === 1) {
            options.callback({ error: "access_denied" });
            return;
          }
          // A entrada no Auth local usa o fetch nativo. Só habilitar a resposta
          // de controle ao receber a autorização específica para o Drive.
          window.fetch = interceptDrive;
          options.callback({ access_token: "local-" + audit.scopes.length, expires_in: 300, scope: options.scope });
        },
      };
    },
  };
  // O controle do seletor fica fora de <dialog>, como o SDK no navegador.
  // O clique falha se a janela nativa da aplicação tornar o seletor inerte.
  class View {
    setIncludeFolders() { return this; }
    setSelectFolderEnabled() { return this; }
    setMimeTypes() { return this; }
  }
  class PickerBuilder {
    callback!: (reply: unknown) => void;
    addView() { return this; }
    setDeveloperKey() { return this; }
    setAppId() { return this; }
    setTitle() { return this; }
    setLocale() { return this; }
    setOAuthToken(value: string) {
      if (value !== "local-" + audit.scopes.length) throw new Error("Autorização incorreta.");
      return this;
    }
    setCallback(callback: (reply: unknown) => void) { this.callback = callback; return this; }
    build() {
      const panel = document.createElement("section");
      panel.style.cssText = "position:fixed;inset:15% 8%;z-index:99999;background:white;";
      for (const id of ["ensaio", "estudo", "longa", "cancelar"]) {
        const button = document.createElement("button");
        button.textContent = "Controle " + id;
        button.onclick = () => this.callback(id === "cancelar" ? { action: "cancel" } :
          { action: "picked", docs: [{ id, mimeType: "application/vnd.google-apps.folder" }] });
        panel.append(button);
      }
      return {
        setVisible(show: boolean) { if (show) document.body.append(panel); else panel.remove(); },
        dispose() { panel.remove(); },
      };
    }
  }
  const picker = { DocsView: View, PickerBuilder, ViewId: { FOLDERS: "folders" },
    Action: { CANCEL: "cancel", PICKED: "picked", ERROR: "error" } };
  Object.assign(window, { google: { accounts: { oauth2 }, picker } });

  let pending: Copy | undefined;
  const files = new Map<string, Copy>();
  const folders = new Map<string, {id:string; name:string; appProperties:{solanoAuto:string}}>();
  const nativeFetch = window.fetch.bind(window);
  const interceptDrive: typeof fetch = async (input, init) => {
    const address = input instanceof Request ? input.url : String(input);
    if (!address.startsWith("https://www.googleapis.com/")) return nativeFetch(input, init);
    const url = new URL(address);
    const request = new Request(input, init);
    if (request.headers.get("Authorization") !== "Bearer local-" + audit.scopes.length)
      return new Response(null, { status: 401 });
    if (url.pathname === "/drive/v3/about") {
      const sub = sessionStorage.getItem("solano-teste");
      return Response.json({ user: { emailAddress: sub + "@example.test" } });
    }
    if (/^\/drive\/v3\/files\/(ensaio|estudo|longa)$/.test(url.pathname)) {
      const id = url.pathname.split("/").at(-1)!;
      if (audit.pauseFolder) {
        audit.validating = true;
        await new Promise<void>(resolve => window.addEventListener("liberar-pasta", () => resolve(), { once: true }));
        audit.validating = false;
      }
      return Response.json({ id, name: id === "longa" ? "Acompanhamentos " + "A".repeat(90) : "Pasta de " + id, trashed: false,
        mimeType: "application/vnd.google-apps.folder", capabilities: { canAddChildren: true } });
    }
    const target = url.pathname.split("/").at(-1)!;
    if (url.pathname === "/drive/v3/files/root") return Response.json({ id:"root-ID" });
    if (request.method === "GET" && folders.has(target)) return Response.json(folders.get(target));
    if (url.pathname === "/drive/v3/files" && request.method === "POST") {
      const folder = { ...await request.json(), trashed:false, capabilities:{canAddChildren:true} };
      if (folders.has(folder.id)) return new Response(null, { status:409 });
      folders.set(folder.id, folder);
      audit.actions.push("pasta " + folder.name);
      return Response.json(folder);
    }
    if (url.searchParams.get("uploadType") === "multipart") {
      const old = files.get(target);
      if (request.method === "PATCH" && (!old || request.headers.get("If-Match") !== '"' + old.version + '"'))
        return new Response(null, {status:412});
      const payload = new Uint8Array(await request.arrayBuffer());
      const boundary = request.headers.get("Content-Type")!.split("boundary=")[1]!;
      // As fronteiras são ASCII. Só o JSON é decodificado, mantendo o ZIP byte a byte.
      const separator = (from:number) => {
        for (let i=from; i<payload.length-3; i++)
          if (payload[i]===13 && payload[i+1]===10 && payload[i+2]===13 && payload[i+3]===10) return i+4;
        throw new Error("Separador multipart ausente.");
      };
      const start = separator(0);
      const meta = JSON.parse(new TextDecoder().decode(payload.subarray(start, payload.indexOf(13,start))));
      const bytes = payload.slice(separator(start), -("\r\n--" + boundary + "--\r\n").length);
      const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
      const sha256Checksum = Array.from(digest, b => b.toString(16).padStart(2,"0")).join("");
      const file = {...old, ...meta, size:bytes.length, trashed:false, sha256Checksum,
        version:String(Number(old?.version ?? "0")+1)};
      if (!old && files.has(file.id)) return new Response(null,{status:409});
      files.set(file.id,file);
      audit.saved[file.id] = Array.from(bytes);
      audit.names[file.id] = file.name;
      audit.parents[file.id] = file.parents;
      audit.actions.push("auto " + request.method);
      return Response.json(file);
    }
    if (url.pathname === "/drive/v3/files") {
      const q = url.searchParams.get("q") ?? "";
      const id = /key='requestId' and value='([^']+)'/.exec(q)?.[1];
      const marker = /key='solanoAuto' and value='([^']+)'/.exec(q)?.[1];
      if (marker) return Response.json({files:[...folders.values(),...files.values()]
        .filter(item => item.appProperties.solanoAuto === marker)});
      const root = q.includes("'root' in parents");
      if (id) audit.actions.push((root ? "raiz " : "consulta ") + id);
      if (audit.delayedIndex) return Response.json({ files: [] });
      const matches = [...files.values()]
        .map(file => ({ ...file, parents: audit.parents[file.id] ?? [] }))
        .filter(file => (!id || file.appProperties.requestId === id) && (!root || !file.parents.length));
      return Response.json({ files: audit.omitChecksum
        ? matches.map(item => ({ ...item, version: "2", sha256Checksum: undefined })) : matches });
    }
    if (url.pathname === "/drive/v3/files/generateIds") {
      audit.actions.push("reserva");
      return Response.json({ ids: ["local-" + (files.size + folders.size + 1)] });
    }
    if (url.pathname === "/upload/drive/v3/files" && request.method === "POST") {
      const metadata = await request.json() as Copy;
      audit.actions.push("início " + metadata.appProperties.requestId);
      if (files.has(metadata.id)) return new Response(null, { status: 409 });
      pending = metadata;
      return new Response(null, { headers: { Location: url.origin + url.pathname + "?upload_id=local" } });
    }
    if (url.pathname === "/upload/drive/v3/files" && request.method === "PUT" && pending) {
      audit.actions.push("envio " + pending.appProperties.requestId);
      const buffer = await request.arrayBuffer();
      const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", buffer));
      const sha256Checksum = Array.from(digest, b => b.toString(16).padStart(2, "0")).join("");
      const file = { ...pending, size: buffer.byteLength, version: "1", trashed: false, sha256Checksum };
      files.set(file.id, file);
      audit.saved[file.id] = Array.from(new Uint8Array(buffer));
      audit.names[file.id] = file.name;
      audit.parents[file.id] = file.parents ?? [];
      pending = undefined;
      return files.size === 1 ? new Response(null, { status: 401 }) : Response.json(file);
    }
    const stored = files.get(url.pathname.split("/").at(-1)!);
    if (request.method === "GET" && stored)
      return url.searchParams.get("alt") === "media"
        ? new Response(new Uint8Array(audit.saved[stored.id]!))
        : Response.json(audit.externalEdit ? {...stored, version:"99"} : audit.omitChecksum ? { ...stored, version: "2", sha256Checksum: undefined } : stored,
            {headers:{ETag:'"' + stored.version + '"'}});
    return new Response(null, { status: 404 });
  };
}
