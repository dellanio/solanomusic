import { z } from "zod";
import { parseProject, type Project } from "../core/archive";

export type DraftOperation = {
  operationId: string;
  project: Project;
  base: number;
  /** Ausente nos registros antigos e nos pedidos que podem ter chegado à conta. */
  queued?: true | undefined;
};
export type Draft = {
  uid: string;
  copyId: string;
  project: Project;
  base: number;
  updated: number;
  operation: DraftOperation | null;
};

export class DraftConflictError extends Error {
  constructor() {
    super("Outra edição já ocupa este rascunho. Salve sua versão como uma nova cópia.");
  }
}

type Change = (current: Draft | undefined) => Draft | undefined;

function operation(project: Project, base: number): DraftOperation {
  return { project, base, operationId: crypto.randomUUID(), queued: true };
}

function same(a: Project, b: Project) {
  return JSON.stringify(a) === JSON.stringify(b);
}

const revision = z.number().int().nonnegative().safe();
const projectSchema = z.unknown().transform(parseProject);
const record = z
  .object({
    uid: z.string().min(1),
    copyId: z.string().min(1),
    project: projectSchema,
    base: revision,
    updated: revision,
    operation: z
      .object({
        base: revision,
        // O armazenamento antigo aceitava o formato hexadecimal 8-4-4-4-12.
        // Conservar a chave original para reconhecer envios já confirmados.
        operationId: z.guid(),
        queued: z.literal(true).optional(),
        project: projectSchema,
      })
      .strict()
      .nullable(),
  })
  .strict();

function recover(row: unknown, uid: string): Draft {
  try {
    const draft = record.parse(row);
    const op = draft.operation;
    if (
      draft.uid === uid &&
      (!op || (op.base === draft.base && op.project.score.id === draft.project.score.id))
    )
      return draft;
  } catch {
    // Preservar o registro inválido em disco sem enviar seu conteúdo.
  }
  throw new Error("Rascunho local inválido. Tente abrir a versão salva na conta.");
}

// O editor pode modificar project sem alterar a cópia congelada para a rede.
function detach(draft: Draft) {
  if (draft.operation?.project === draft.project) {
    draft.operation.project = structuredClone(draft.project);
  }
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) throw new Error("Armazenamento local indisponível.");
    const opening = indexedDB.open("solanomusic-drafts", 1);
    opening.onupgradeneeded = () => {
      const table = opening.result.createObjectStore("drafts", { keyPath: ["uid", "copyId"] });
      table.createIndex("owner", "uid");
    };
    opening.onerror = () => reject(new Error("Não foi possível abrir os rascunhos deste aparelho."));
    opening.onsuccess = () => resolve(opening.result);
  });
}

async function transaction(uid: string, copyId?: string, apply?: Change, damaged?: () => void): Promise<Draft[]> {
  const db = await openDatabase();
  try {
    return await new Promise<Draft[]>((resolve, reject) => {
      const tx = db.transaction("drafts", apply ? "readwrite" : "readonly");
      const table = tx.objectStore("drafts");
      const rows: Draft[] = [];
      // O sucesso de put() não significa que a transação foi confirmada.
      tx.oncomplete = () => resolve(rows);
      tx.onabort = () => reject(new Error("Não foi possível gravar no aparelho. Baixe uma cópia .solano."));
      if (copyId === undefined) {
        const all = table.index("owner").getAll(uid);
        all.onsuccess = () => {
          for (const stored of all.result) {
            try {
              rows.push(recover(stored, uid));
            } catch {
              // O diagnóstico informa apenas a quantidade. O registro
              // permanece isolado e não entra na fila de envio.
              damaged?.();
            }
          }
        };
        return;
      }
      const key = [uid, copyId];
      const read = table.get(key);
      read.onsuccess = () => {
        try {
          const current = read.result === undefined ? undefined : recover(read.result, uid);
          const next = apply ? apply(current) : current;
          if (next !== current) {
            if (next) table.put(next);
            else table.delete(key);
          }
          if (next) rows.push(next);
        } catch (error) {
          tx.abort();
          reject(error);
        }
      };
    });
  } finally {
    db.close();
  }
}

/**
 * Cada aba usa um copyId próprio. O pedido em trânsito fica congelado até o
 * recibo. Edições posteriores se acumulam em project, inclusive sem rede.
 */
export class DraftStore {
  private readonly memory = new Map<string, Draft>();
  private readonly observed = new Map<string, number>();
  private tail = Promise.resolve();

  constructor(
    readonly uid: string,
    readonly trusted: boolean,
  ) {
    if (!uid) throw new Error("Entre na conta para acessar seus rascunhos.");
  }

  // Também serializa o caso em que a abertura do banco termina fora de ordem.
  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = this.tail.then(task);
    this.tail = result.then(
      () => {},
      () => {},
    );
    return result;
  }

  hasPendingMemory() {
    return !this.trusted && [...this.memory.values()].some(draft => !!draft.operation);
  }

  async list(): Promise<Draft[]> {
    return (await this.inspect()).rows;
  }

  inspect(): Promise<{ rows: Draft[]; damaged: number }> {
    return this.enqueue(async () => {
      let damaged = 0;
      const rows = this.trusted ? await transaction(this.uid, undefined, undefined, () => { damaged++; })
        : structuredClone([...this.memory.values()]);
      for (const row of rows) {
        detach(row);
        if (!this.observed.has(row.copyId)) this.observed.set(row.copyId, row.updated);
      }
      return { rows: rows.sort((a, b) => b.updated - a.updated), damaged };
    });
  }

  get(copyId: string): Promise<Draft | undefined> {
    return this.change(copyId);
  }

  /** Um reenvio não autoriza adotar uma edição nova de outra aba. */
  current(copyId: string): Promise<Draft | undefined> {
    return this.change(copyId, undefined, true);
  }

  /** Antes do primeiro envio, congelar a edição mais recente na mesma transação
   * que registra a tentativa. Se o recibo se perder, reabrir repete esses bytes. */
  beginSend(copyId: string): Promise<Draft | undefined> {
    return this.change(copyId, current => {
      if (!current?.operation?.queued) return current;
      const { operationId, base } = current.operation;
      return { ...current, operation: { operationId, base, project: current.project } };
    });
  }

  private change(copyId: string, apply?: Change, requireCurrent = false, receiptOnly = false): Promise<Draft | undefined> {
    return this.enqueue(async () => {
      if (!copyId) throw new Error("Escolha o rascunho.");
      const update: Change | undefined =
        apply &&
        ((current) => {
          if (current?.updated !== this.observed.get(copyId)) throw new DraftConflictError();
          const next = apply(current);
          if (next && next !== current) {
            // Diferenciar inclusive duas gravações no mesmo milissegundo.
            next.updated = Math.max(Date.now(), (current?.updated ?? 0) + 1);
          }
          return next;
        });
      let draft: Draft | undefined;
      if (this.trusted) {
        [draft] = await transaction(this.uid, copyId, update);
      } else {
        const previous = this.memory.get(copyId);
        draft = update ? update(previous) : previous;
        if (draft) this.memory.set(copyId, draft);
        else this.memory.delete(copyId);
        if (!receiptOnly) draft = structuredClone(draft);
      }
      if (requireCurrent && draft?.updated !== this.observed.get(copyId)) throw new DraftConflictError();
      if (draft) {
        this.observed.set(copyId, draft.updated);
        if (!receiptOnly) detach(draft);
      } else this.observed.delete(copyId);
      return draft;
    });
  }

  private async write(copyId: string, input: Project, base: number, cached: boolean, receiptOnly = false): Promise<Draft> {
    if (!copyId || !Number.isSafeInteger(base) || base < 0)
      throw new Error("Referência de rascunho inválida.");
    const project = parseProject(input);
    const result = await this.change(copyId, (current) => {
      if (current && current.project.score.id !== project.score.id) throw new DraftConflictError();
      if (cached && current && (current.operation || base < current.base)) throw new DraftConflictError();
      if (current && same(project, current.project) && (!cached || base === current.base)) return current;
      const revision = cached ? base : (current?.base ?? base);
      return {
        uid: this.uid,
        copyId,
        project,
        base: revision,
        updated: Date.now(),
        operation: cached ? null : (current?.operation ?? operation(project, revision)),
      };
    }, false, receiptOnly);
    return result!;
  }

  save(copyId: string, project: Project, base: number): Promise<Draft> {
    return this.write(copyId, project, base, false);
  }

  // A edição só precisa do recibo. O registro não sai da classe, portanto
  // não é preciso duplicar a grade para separar a operação do projeto.
  async saveReceipt(copyId: string, project: Project, base: number) {
    const row = await this.write(copyId, project, base, false, true);
    return { base: row.base, updated: row.updated, pending: !!row.operation };
  }

  cache(copyId: string, project: Project, revision: number): Promise<Draft> {
    return this.write(copyId, project, revision, true);
  }

  ack(copyId: string, operationId: string, revision: number): Promise<Draft | undefined> {
    return this.change(copyId, (current) => {
      if (!current?.operation || current.operation.operationId !== operationId) return current;
      if (revision !== current.base + 1) throw new Error("A revisão confirmada não corresponde ao envio.");
      return {
        ...current,
        base: revision,
        operation: same(current.project, current.operation.project)
          ? null
          : operation(current.project, revision),
      };
    });
  }

  /** Uma aba que atualizou a cópia entre a consulta e a gravação tem prioridade. */
  async forgetConfirmed(id?: string) {
    let removed = 0;
    for (const row of await this.list()) {
      if (row.operation || !row.base || (id !== undefined && row.project.score.id !== id)) continue;
      try {
        const remaining = await this.change(row.copyId, current =>
          current && !current.operation && current.base > 0 && current.updated === row.updated &&
          current.project.score.id === row.project.score.id ? undefined : current,
        );
        if (!remaining) removed++;
      } catch (error) {
        if (!(error instanceof DraftConflictError)) throw error;
      }
    }
    return removed;
  }

  private eraseModels() {
    let removed = true;
    // Remover pelas chaves do dono, sem abrir nem interpretar dados locais.
    // Uma falha em uma coleção não deve poupar as demais.
    for (const name of ["formacoes", "perfis", "espaco"]) {
      try {
        globalThis.localStorage?.removeItem("solano:" + name + ":conta:" + this.uid);
      } catch {
        removed = false;
      }
    }
    return removed;
  }

  releaseSharedModels() {
    return this.trusted || this.eraseModels();
  }

  // Uso exclusivo do encerramento confirmado. O índice inclui também uma
  // eventual cópia inválida que não pôde ser interpretada por list().
  eraseOwner() {
    return this.enqueue(async () => {
      this.memory.clear();
      this.observed.clear();
      const modelsRemoved = this.eraseModels();
      const checkModels = () => {
        if (!modelsRemoved) throw new Error("Limpe os dados deste site para remover os perfis e modelos locais.");
      };
      if (!globalThis.indexedDB) return checkModels();
      const db = await openDatabase();
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction("drafts", "readwrite");
          const table = tx.objectStore("drafts");
          tx.oncomplete = () => resolve();
          tx.onabort = () => reject(new Error("Não foi possível limpar as cópias neste aparelho."));
          const keys = table.index("owner").openKeyCursor(this.uid);
          keys.onsuccess = () => {
            const cursor = keys.result;
            if (!cursor) return;
            table.delete(cursor.primaryKey);
            cursor.continue();
          };
        });
      } finally {
        db.close();
      }
      checkModels();
    });
  }

  async discard(copyId: string): Promise<void> {
    await this.change(copyId, () => undefined);
  }
}
