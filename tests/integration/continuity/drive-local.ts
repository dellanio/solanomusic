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
  appProperties: { revision: string; requestId: string; scoreId: string; checksum: string };
};
type Audit = {
  scopes: string[];
  gestures: boolean[];
  actions: string[];
  saved: Record<string, number[]>;
  names: Record<string, string>;
  omitChecksum?: boolean;
};
declare global {
  interface Window { driveTest: Audit }
}

// A função inteira roda isolada na página, antes de o editor ser carregado.
// O Drive de controle aceita o PUT e interrompe a resposta antes da confirmação.
export function localDrive() {
  const audit: Audit = { scopes: [], gestures: [], actions: [], saved: {}, names: {} };
  window.driveTest = audit;
  const oauth2 = {
    initTokenClient(options: Consent) {
      return {
        requestAccessToken() {
          audit.gestures.push(navigator.userActivation.isActive);
          audit.scopes.push(options.scope);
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
  Object.assign(window, { google: { accounts: { oauth2 } } });

  let pending: Copy | undefined;
  const files = new Map<string, Copy>();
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
    if (url.pathname === "/drive/v3/files") {
      const q = url.searchParams.get("q") ?? "";
      const id = /key='requestId' and value='([^']+)'/.exec(q)?.[1];
      if (id) audit.actions.push("consulta " + id);
      const matches = [...files.values()].filter(file => !id || file.appProperties.requestId === id);
      return Response.json({ files: audit.omitChecksum
        ? matches.map(item => ({ ...item, version: "2", sha256Checksum: undefined })) : matches });
    }
    if (url.pathname === "/drive/v3/files/generateIds") {
      audit.actions.push("reserva");
      return Response.json({ ids: ["local-" + (files.size + 1)] });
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
      pending = undefined;
      return files.size === 1 ? new Response(null, { status: 401 }) : Response.json(file);
    }
    const stored = files.get(url.pathname.split("/").at(-1)!);
    if (request.method === "GET" && stored)
      return url.searchParams.get("alt") === "media"
        ? new Response(new Uint8Array(audit.saved[stored.id]!))
        : Response.json(audit.omitChecksum ? { ...stored, version: "2", sha256Checksum: undefined } : stored);
    return new Response(null, { status: 404 });
  };
}
