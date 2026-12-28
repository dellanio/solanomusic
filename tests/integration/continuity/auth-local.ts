// Exclusivo do build de integração. Substitui só o seletor externo de conta.
// Persistência, identidade, expiração e autorização usam o SDK e o Auth local.
import { GoogleAuthProvider, signInWithCredential, type Auth, type AuthProvider } from "firebase/auth";

export * from "firebase/auth";

export async function signInWithPopup(auth: Auth, provider: AuthProvider) {
  const progress = (stage: string) => sessionStorage.setItem("solano-auth-local", stage);
  const sub = sessionStorage.getItem("solano-teste");
  progress("verificação local");
  if (auth.app.options.projectId !== "demo-solano" ||
      !/^127\.0\.0\.1(?::[0-9]+)?$/.test(auth.emulatorConfig?.host ?? "") ||
      location.hostname !== "127.0.0.1" ||
      provider.providerId !== "google.com" || !sub || !/^[a-f0-9-]{36}$/.test(sub)) {
    if (auth.app.options.projectId !== "demo-solano") progress("projeto inesperado");
    else if (!auth.emulatorConfig) progress("emulador ausente");
    else if (provider.providerId !== "google.com") progress("provedor inesperado");
    else if (!sub || !/^[a-f0-9-]{36}$/.test(sub)) progress("identidade ausente");
    else progress("origem não confirmada");
    throw new Error("A identidade de controle exige o emulador local.");
  }
  const identity = { sub, email: sub + "@example.test", email_verified: true };
  try {
    progress("credencial local");
    const credential = GoogleAuthProvider.credential(JSON.stringify(identity));
    const signedIn = await signInWithCredential(auth, credential);
    progress("sessão pronta");
    return signedIn;
  } catch (error) {
    const code = (error as { code?: string }).code ?? "";
    progress(/^auth\/[a-z-]+$/.test(code) ? code : "credencial recusada");
    throw error;
  }
}
