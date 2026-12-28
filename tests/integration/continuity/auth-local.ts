// Exclusivo do build de integração. Substitui só o seletor externo de conta.
// Persistência, identidade, expiração e autorização usam o SDK e o Auth local.
import { GoogleAuthProvider, signInWithCredential, type Auth, type AuthProvider } from "firebase/auth";

export * from "firebase/auth";

export async function signInWithPopup(auth: Auth, provider: AuthProvider) {
  const sub = sessionStorage.getItem("solano-teste");
  if (auth.app.options.projectId !== "demo-solano" ||
      auth.emulatorConfig?.host !== "127.0.0.1" ||
      location.hostname !== "127.0.0.1" ||
      provider.providerId !== "google.com" || !sub || !/^[a-f0-9-]{36}$/.test(sub)) {
    throw new Error("A identidade de controle exige o emulador local.");
  }
  const identity = { sub, email: sub + "@example.test", email_verified: true };
  const credential = GoogleAuthProvider.credential(JSON.stringify(identity));
  return signInWithCredential(auth, credential);
}
