// Google Identity Services só é carregado quando a pessoa abre o painel do Drive.
const scope = "https://www.googleapis.com/auth/drive.file";

type Reply = {
  access_token?: string;
  expires_in?: number | string;
  scope?: string;
  error?: string;
};
type OAuth = {
  initTokenClient(options: {
    client_id: string;
    scope: string;
    login_hint: string;
    include_granted_scopes: boolean;
    callback: (reply: Reply) => void;
    error_callback: (error: { type: string }) => void;
  }): { requestAccessToken(): void };
};

function oauth(): OAuth | undefined {
  return (globalThis as { google?: { accounts?: { oauth2?: OAuth } } }).google?.accounts?.oauth2;
}

let loading: Promise<void> | undefined;
export async function preloadDrive(): Promise<void> {
  if (oauth()) return;
  if (loading) return loading;
  loading = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    const timer = setTimeout(fail, 15000);
    function fail() {
      clearTimeout(timer);
      script.remove();
      reject(new Error("Não foi possível carregar o Google Drive. Verifique sua conexão."));
    }
    script.onerror = fail;
    script.onload = () => {
      clearTimeout(timer);
      if (!oauth()) fail();
      else resolve();
    };
    document.head.appendChild(script);
  }).finally(() => {
    loading = undefined;
  });
  return loading;
}

export type Grant = { token: string; expires: number; signal: AbortSignal };

export async function authorize(clientId: string, googleId: string, signal: AbortSignal): Promise<Grant> {
  if (!oauth()) await preloadDrive();
  signal.throwIfAborted();
  return new Promise<Grant>((resolve, reject) => {
    const cancelled = new Error("Autorização do Drive cancelada. Você pode continuar editando.");
    const stop = () => reject(cancelled);
    const client = oauth()!.initTokenClient({
      client_id: clientId,
      scope,
      login_hint: googleId,
      include_granted_scopes: false,
      callback(reply) {
        signal.removeEventListener("abort", stop);
        if (signal.aborted || reply.error === "access_denied") return stop();
        const seconds = Number(reply.expires_in);
        if (
          reply.error ||
          !reply.access_token ||
          !reply.scope?.split(" ").includes(scope) ||
          !Number.isFinite(seconds) ||
          seconds <= 0
        ) {
          return reject(new Error("O Google não autorizou o acesso aos arquivos do SolanoMusic."));
        }
        resolve({ token: reply.access_token, expires: Date.now() + seconds * 1000, signal });
      },
      error_callback(error) {
        signal.removeEventListener("abort", stop);
        if (error.type === "popup_closed") return stop();
        reject(new Error("Permita janelas pop-up e tente conectar o Drive novamente."));
      },
    });
    signal.addEventListener("abort", stop, { once: true });
    client.requestAccessToken();
  });
}
