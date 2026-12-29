import type { DraftStore } from "../drafts";

// Uma sessão expirada interrompe a edição. Só o mesmo UID pode retomar a fila
// em memória. Não há token, senha, nome ou projeto gravado no navegador aqui.
export class SuspendedDrafts {
  private stores = new Map<string, DraftStore>();
  get pending() { return this.stores.size > 0; }
  hold(store: DraftStore, explicitExit: boolean) {
    if (!explicitExit && !store.trusted) this.stores.set(store.uid, store);
  }
  take(uid: string) {
    const store = this.stores.get(uid);
    this.stores.delete(uid);
    return store;
  }
}
