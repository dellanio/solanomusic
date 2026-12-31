import type { Project } from "../../core/archive";
import { DraftConflictError, DraftStore, type Draft } from "../drafts";
import { uid } from "../music";
import { ApiFailure, type CloudApi, type Remote } from "./client";
import { copyOf } from "./checkpoints";

const empty = () => ({
  base: 0,
  pending: false,
  sending: false,
  localTime: 0,
  conflict: null as Remote | null,
  error: "",
  localError: false,
});
export class Sync {
  private copyId: string = uid();
  private active = "";
  private state = empty();
  private disposed = false;
  private listeners = new Set<() => void>();
  private timer?: ReturnType<typeof setTimeout>;
  private inflight: Promise<void> | null = null;
  private saving = Promise.resolve();
  private serial = 0;
  constructor(
    public readonly store: DraftStore,
    private api: Pick<CloudApi, "append" | "read">,
    private confirmed?: (id:string, revision:number)=>void,
  ) {}
  snapshot = () => this.state;
  confirmedRevision(scoreId: string): number | undefined {
    const { base, pending, sending, conflict, localError } = this.state;
    return !this.disposed && this.active === scoreId && base > 0 &&
      !pending && !sending && !conflict && !localError ? base : undefined;
  }
  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  };
  private patch(values: Partial<ReturnType<typeof empty>>) {
    if (this.disposed) return;
    this.state = { ...this.state, ...values };
    this.listeners.forEach((f) => f());
  }
  private adopt(d: Draft) {
    this.active = d.project.score.id;
    this.copyId = d.copyId;
    this.patch({ ...empty(), base: d.base, localTime: d.updated, pending: !!d.operation });
  }
  assertSwitchable() {
    if (this.disposed) throw new ApiFailure(401);
    if (this.state.pending || this.state.sending)
      throw new Error("Sincronize as alterações ou preserve uma cópia antes de trocar de partitura.");
  }
  detach(id: string) {
    if (this.active !== id) return;
    this.assertSwitchable();
    clearTimeout(this.timer);
    this.serial++;
    this.active = "";
    this.copyId = uid();
    this.patch(empty());
  }
  async forgetConfirmed(id?: string) {
    await this.saving;
    if (this.disposed) throw new ApiFailure(401);
    const key = this.copyId;
    const serial = this.serial;
    const removed = await this.store.forgetConfirmed(id);
    // A limpeza não é uma reabertura. Se outra aba passou a editar a mesma
    // cópia, manter o rascunho dela e separar a próxima gravação desta aba.
    const unchanged = () => !this.disposed && key === this.copyId && serial === this.serial &&
      (id === undefined || this.active === id) && !this.state.pending && !this.state.sending;
    if (unchanged() && this.state.localTime) {
      try {
        if (await this.store.current(key)) return removed;
      } catch (error) {
        if (!(error instanceof DraftConflictError)) throw error;
      }
      if (unchanged()) {
        this.copyId = uid();
        this.patch({ localTime: 0 });
      }
    }
    return removed;
  }
  async attach(r: Remote) {
    this.assertSwitchable();
    const d = await this.store.cache(uid(), r.project, r.revision);
    this.assertSwitchable();
    this.adopt(d);
  }
  async resume(copyId: string) {
    this.assertSwitchable();
    const d = await this.store.get(copyId);
    if (!d || d.uid !== this.store.uid) throw new Error("Rascunho indisponível.");
    this.assertSwitchable();
    this.adopt(d);
    if (d.operation) this.schedule(50);
    return d.project;
  }
  /** Não descarta a edição anterior antes da confirmação da transação local da cópia. */
  async fork(p: Project) {
    await this.saving;
    if (this.disposed || this.state.sending) throw new Error("Aguarde o fim da sincronização.");
    const previous = this.copyId;
    const copy = copyOf(p);
    const fresh = await this.store.save(uid(), copy, 0);
    this.adopt(fresh);
    await this.store.discard(previous).catch(() => {
      /* A outra aba pode ter uma edição posterior. */
    });
    this.schedule(50);
    return copy;
  }
  async edit(project: Project, manual = false) {
    if (this.disposed) return;
    if (this.active !== project.score.id) {
      this.assertSwitchable();
      this.copyId = uid();
      this.active = project.score.id;
      this.patch(empty());
    }
    const key = this.copyId,
      serial = ++this.serial;
    const { base } = this.state;
    this.patch({ pending: true, localTime: 0 });
    this.saving = this.store
      .saveReceipt(key, project, base)
      .then((d) => {
        if (key !== this.copyId || serial !== this.serial) return;
        this.patch({
          base: d.base,
          localTime: d.updated,
          pending: d.pending,
          localError: false,
          ...(this.state.localError ? { error: "" } : {}),
        });
        if (d.pending && !this.state.conflict) this.schedule(manual ? 0 : 850);
      })
      .catch((error) => {
        if (key !== this.copyId || serial !== this.serial) return;
        this.patch({
          pending: true,
          localTime: 0,
          localError: true,
          error:
            error instanceof DraftConflictError
              ? error.message
              : "Falha ao gravar o rascunho. Exporte uma cópia .solano agora.",
        });
      });
    await this.saving;
  }
  private schedule(delay: number) {
    if (this.disposed) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), delay);
  }
  flush = (): Promise<void> => {
    clearTimeout(this.timer);
    if (this.inflight) return this.inflight;
    this.inflight = this.send().finally(() => {
      this.inflight = null;
    });
    return this.inflight;
  };
  private async send() {
    await this.saving;
    if (this.disposed || this.state.localError || this.state.conflict || !this.state.pending) return;
    const key = this.copyId;
    this.patch({ sending: true, error: "" });
    try {
      while (!this.disposed && !this.state.localError && key === this.copyId) {
        // Sem rede ainda é seguro reunir as edições feitas no aparelho.
        if (globalThis.navigator?.onLine === false) throw new ApiFailure(0);
        const draft = await this.store.beginSend(key);
        if (!draft?.operation || this.disposed || this.state.localError) return;
        const op = draft.operation;
        const receipt = await this.api.append(op);
        if (this.disposed) return;
        this.confirmed?.(op.project.score.id, receipt.revision);
        const next = await this.store.ack(key, op.operationId, receipt.revision);
        if (!next || this.disposed) return;
        this.patch({ base: next.base });
        if (this.state.localError) return;
        if (!next.operation) {
          const serial = this.serial;
          await this.saving;
          const latest = await this.store.current(key);
          if (serial !== this.serial) continue;
          if (!latest?.operation && !this.state.localError) {
            this.patch({ pending: false, localTime: latest?.updated ?? 0 });
            return;
          }
        }
      }
    } catch (e) {
      if (this.disposed || this.state.localError) return;
      if (e instanceof ApiFailure && e.status === 409) {
        const remote = await this.api.read(this.active).catch(() => null);
        if (this.state.localError) return;
        this.patch({
          conflict: remote,
          error: remote ? e.message : "Conflito. Reconecte para comparar as versões.",
        });
      } else {
        this.patch({
          localError: e instanceof DraftConflictError,
          error: e instanceof Error ? e.message : "Falha na sincronização.",
        });
        if (e instanceof ApiFailure && e.status === 0) this.schedule(15000);
      }
    } finally {
      this.patch({ sending: false });
    }
  }
  dispose() {
    this.disposed = true;
    clearTimeout(this.timer);
    this.listeners.clear();
  }
}
