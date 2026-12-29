import { SuspendedDrafts } from "./recovery";
import { initializeApp } from "firebase/app";
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  connectAuthEmulator,
  GoogleAuthProvider,
  initializeAuth,
  inMemoryPersistence,
  onAuthStateChanged,
  reauthenticateWithPopup,
  setPersistence,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import { DraftStore } from "../drafts";
import { DriveClient, type DriveFolder, type DriveItem } from "../drive";
import { uid } from "../music";
import { CloudApi, ApiFailure, configFrom } from "./client";
import { Sync } from "./sync";
import type { Project } from "../../core/archive";

const config = globalThis.location?.protocol === "file:" ? null : configFrom(import.meta.env);
const trustKey = "solano:dispositivo-confiavel";
function remembered() {
  try {
    return localStorage.getItem(trustKey) === "sim";
  } catch {
    return false;
  }
}
const auth = config
  ? initializeAuth(initializeApp(config.firebase), {
      persistence: remembered() ? browserLocalPersistence : inMemoryPersistence,
      popupRedirectResolver: browserPopupRedirectResolver,
    })
  : null;
if (auth && config?.emulator)
  connectAuthEmulator(auth, "http://" + config.emulator, { disableWarnings: true });
export const configured = Boolean(auth);
let trusted = remembered();
let exiting = false;
export async function login(remember: boolean) {
  if (!auth) throw new Error("O login ainda não está configurado neste endereço.");
  try {
    trusted = remember;
    await setPersistence(auth, remember ? browserLocalPersistence : inMemoryPersistence);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    await signInWithPopup(auth, provider);
    if (remember) localStorage.setItem(trustKey, "sim");
    else {
      try {
        localStorage.removeItem(trustKey);
      } catch {
        /* O modo compartilhado não depende de disco. */
      }
    }
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request")
      throw new Error("Entrada cancelada. Sua partitura continua aqui.");
    if (code === "auth/popup-blocked")
      throw new Error("Permita a janela de login do Google neste navegador e tente novamente.");
    if (code === "auth/unauthorized-domain")
      throw new Error("Este endereço ainda não está autorizado no Firebase.");
    throw new Error("Não foi possível entrar. Confira a conexão e tente novamente.");
  }
}
export async function logout() {
  if (!auth) return;
  exiting = true;
  try {
    await signOut(auth);
  } finally {
    exiting = false;
  }
  trusted = false;
  try {
    localStorage.removeItem(trustKey);
  } catch {
    /* Sessão em memória. */
  }
  await setPersistence(auth, inMemoryPersistence);
}

export class DamagedDraftsError extends Error {
  constructor() {
    super("Há rascunhos locais danificados nesta conta. Encerrar apagará também esses registros.");
  }
}

export class Account {
  readonly sync: Sync;
  readonly api: CloudApi;
  readonly drive: DriveClient | null;
  readonly email: string;
  readonly id: string;
  private closed = false;
  private driveCopies = new Map<string, DriveItem>();
  private requests = new Map<string, string>();
  #driveRequests = new Map<string, { request: string; folder: DriveFolder | null; confirmed: boolean }>();
  readonly trusted: boolean;
  constructor(user: User, personal: boolean, recovered?: DraftStore) {
    if (recovered && (recovered.uid !== user.uid || recovered.trusted)) throw new ApiFailure(401);
    this.trusted = recovered ? false : personal;
    this.id = user.uid;
    const google = user.providerData.find((d) => d.providerId === "google.com");
    this.email = google?.email ?? user.email ?? "Conta Google";
    this.api = new CloudApi(config!.url, async (renew) => {
      if (this.closed || auth?.currentUser !== user) throw new ApiFailure(401);
      try {
        return await user.getIdToken(renew);
      } catch {
        throw new ApiFailure(navigator.onLine ? 401 : 0);
      }
    });
    this.sync = new Sync(recovered ?? new DraftStore(user.uid, this.trusted), this.api);
    this.drive = config?.driveId && google ? new DriveClient(config.driveId, google.uid, this.email, config.picker) : null;
  }
  private async checkClosing(discardDamaged: boolean) {
    this.sync.assertSwitchable();
    const store = this.sync.store;
    const local = await store.inspect();
    // No modo compartilhado, só a solicitação de encerramento exige
    // verificar se há edições desse UID de uma sessão pessoal anterior.
    const personal = !store.trusted && globalThis.indexedDB
      ? await new DraftStore(this.id, true).inspect() : null;
    if (local.rows.some(row => row.operation) || personal?.rows.some(row => row.operation))
      throw new Error("Entre neste aparelho como pessoal e sincronize as edições pendentes antes de encerrar.");
    if (!discardDamaged && (local.damaged || personal?.damaged)) throw new DamagedDraftsError();
    this.sync.assertSwitchable();
  }
  async closeAccount(confirm: string, discardDamaged = false) {
    if (confirm !== "ENCERRAR") throw new Error("Digite ENCERRAR para confirmar.");
    const user = auth?.currentUser;
    if (!user || user.uid !== this.id || this.closed) throw new ApiFailure(401);
    await this.checkClosing(discardDamaged);
    if (auth?.currentUser !== user || this.closed) throw new ApiFailure(401);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    try {
      const credential = await reauthenticateWithPopup(user, provider);
      if (credential.user.uid !== this.id || auth?.currentUser !== user || this.closed)
        throw new ApiFailure(401);
      await user.getIdToken(true);
    } catch {
      throw new Error("Confirmação interrompida. Para encerrar, escolha a mesma conta Google.");
    }
    const store = this.sync.store;
    await this.checkClosing(discardDamaged);
    if (auth?.currentUser !== user || this.closed) throw new ApiFailure(401);
    await this.api.closeAccount(confirm);
    // eraseOwner remove também os cadastros do navegador, uma vez por conta.
    this.finish();
    let failed = false;
    try {
      await store.eraseOwner();
    } catch {
      failed = true;
    }
    try {
      if (auth?.currentUser === user) await logout();
    } finally {
      if (failed) window.alert("Conta encerrada. Limpe os dados deste site no navegador para remover as cópias locais.");
    }
  }
  async restore(id: string, from: number, base: number) {
    const key = JSON.stringify([id, from, base]);
    if (!this.requests.has(key)) this.requests.set(key, uid());
    return this.api.restore(id, from, base, this.requests.get(key)!);
  }
  lastDrive(id: string) {
    return this.driveCopies.get(id);
  }
  drivePlan(p: Project, base: number, forceNew = false) {
    if (!this.drive || this.sync.confirmedRevision(p.score.id) !== base) return;
    const key = p.score.id + ":" + base;
    const previous = forceNew ? undefined : this.#driveRequests.get(key);
    const selected = this.drive.folder;
    const different = previous && (previous.folder?.id !== selected?.id || previous.folder?.name !== selected?.name);
    // Se o POST pode ter ocorrido, recuperar o recibo original antes de criar
    // em outro lugar. Uma nova cópia explícita recebe seu próprio pedido.
    const retry = !!(different && previous && !previous.confirmed && this.drive.reserved(previous.request));
    const entry = !different || retry ? previous : undefined;
    const name = this.drive.copyName(p, base, entry?.request);
    return { key, entry, name, folder: entry ? entry.folder : selected, retry };
  }

  async saveDrive(p: Project, forceNew = false) {
    if (this.closed || auth?.currentUser?.uid !== this.id) throw new ApiFailure(401);
    const { base } = this.sync.snapshot();
    const plan = this.drivePlan(p, base, forceNew);
    if (!this.drive || !plan)
      throw new Error("Sincronize a revisão com a conta antes de enviar ao Drive.");
    const score = p.score.id;
    const entry = plan.entry ?? { request: uid(), folder: plan.folder, confirmed: false };
    this.#driveRequests.set(plan.key, entry);
    const copy = await this.drive.save(
      p, base, entry.request, forceNew ? undefined : this.lastDrive(score), entry.folder,
    );
    if (this.closed || auth?.currentUser?.uid !== this.id || this.#driveRequests.get(plan.key) !== entry)
      throw new ApiFailure(401);
    entry.confirmed = true;
    this.driveCopies.set(score, copy);
    return copy;
  }
  disconnect() {
    this.drive?.disconnect();
    this.driveCopies.clear();
    this.#driveRequests.clear();
  }
  private finish() {
    this.closed = true;
    this.sync.dispose();
    this.api.dispose();
    this.disconnect();
    this.requests.clear();
  }
  dispose() {
    if (this.closed) return;
    this.finish();
    if (!this.sync.store.releaseSharedModels()) {
      // Deixar o observador substituir a sessão antes de mostrar o aviso.
      queueMicrotask(() => window.alert(
        "Não foi possível remover todos os perfis e modelos deste aparelho compartilhado. " +
        "Salve as obras locais e limpe os dados deste site no navegador.",
      ));
    }
  }
}
export function observe(callback: (session: Account | null, interrupted: boolean) => void) {
  if (!auth) {
    callback(null, false);
    return () => {};
  }
  let session: Account | null = null;
  const suspended = new SuspendedDrafts();
  const stop = onAuthStateChanged(auth, (user) => {
    const interrupted = !!session && !exiting &&
      (session.sync.snapshot().pending || session.sync.store.hasPendingMemory());
    if (session) {
      if (interrupted) suspended.hold(session.sync.store, exiting);
      session.dispose();
    }
    session = user ? new Account(user, trusted, suspended.take(user.uid)) : null;
    callback(session, !user && interrupted);
  });
  return () => {
    session?.dispose();
    stop();
  };
}
