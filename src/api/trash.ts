import { randomUUID } from "node:crypto";
import { z } from "zod";
import { identifier } from "../core/model";
import { ApiError, assertOpen, DamagedRevision, missing, pathOf, scoreItem, storedScore, type Scores } from "./scores";
import type { Jobs } from "./jobs/start";

const retention = 30 * 86_400_000;
const base = z.number().int().positive().safe();
const move = z.object({ base, operationId: identifier }).strict();
const recover = move.extend({ trashId: identifier }).strict();
const discard = z.object({ base, trashId: identifier, confirm: z.literal("EXCLUIR") }).strict();
const binItem = scoreItem.extend({
  trashId: identifier, deletedAt: z.number().int().nonnegative(), expiresAt: z.number().int().positive(),
});
const action = z.object({ signature: z.string(), receipt: z.union([binItem, scoreItem]) });

function changed(): never {
  throw new ApiError(409, "A partitura ou a lixeira mudou. Atualize a biblioteca.");
}
function invalid(): never {
  throw new ApiError(400, "Confira a revisão, a confirmação e a operação da lixeira.");
}
function unavailable(): never {
  throw new ApiError(503, "Não foi possível concluir o descarte. Tente novamente.");
}
function listed(item: z.infer<typeof storedScore>) {
  const { trashId, deletedAt, expiresAt } = item.trash!;
  return { ...scoreItem.parse(item), trashId, deletedAt, expiresAt };
}

export class Trash {
  constructor(private readonly scores: Scores, private readonly jobs: Jobs,
    private readonly now: () => number = Date.now) {}

  // A biblioteca também recolhe itens vencidos. Um erro na remoção física
  // não impede o acesso a obras ativas. Ao abrir a lixeira, ele é informado.
  async library(uid: string) {
    const rows = await this.scores.entries(uid);
    await this.sweep(uid, rows).catch(() => undefined);
    const due = rows.filter(row => !row.trash && (row.reviewAt ?? 0) <= this.now())
      .sort((a, b) => (a.reviewAt ?? 0) - (b.reviewAt ?? 0));
    for (const row of due.slice(0, 2))
      await this.scores.history(uid, row.id).catch(() => undefined);
    const active = [];
    for (const row of rows) {
      if (row.trash) continue;
      try {
        active.push(await this.scores.index(uid, row));
      } catch (error) {
        if (error instanceof DamagedRevision) {
          await assertOpen(this.scores.db, uid);
          const current = await this.scores.db.read(pathOf(uid, row.id));
          const check = storedScore.safeParse(current);
          if (check.success && !check.data.trash && check.data.id === row.id && check.data.revision === row.revision)
            active.push({ ...scoreItem.parse(row), damaged: true });
        } else if (!(error instanceof ApiError && error.status === 404)) throw error;
      }
    }
    return active.sort((a, b) => b.updated - a.updated || a.id.localeCompare(b.id));
  }

  async list(uid: string) {
    const rows = await this.scores.entries(uid);
    await this.jobs.sweep(uid);
    await this.sweep(uid, rows);
    const now = this.now();
    return rows.filter(item => item.trash && !item.trash.purge && item.trash.expiresAt > now)
      .map(listed).sort((a, b) => b.deletedAt - a.deletedAt);
  }

  private async sweep(uid: string, rows: z.infer<typeof storedScore>[]) {
    const now = this.now();
    const due = rows.filter(item => item.trash && (item.trash.purge || item.trash.expiresAt <= now));
    // Se houver mais de oito obras, as seguintes continuam inacessíveis
    // e serão recolhidas nas próximas consultas da conta.
    for (const row of due.slice(0, 8)) await this.purge(uid, row.id, row.trash!.trashId);
  }

  async change(uid: string, id: string, mode: "trash" | "recover", input: unknown) {
    const parsed = (mode === "trash" ? move : recover).safeParse(input);
    if (!parsed.success) invalid();
    const request = parsed.data;
    const target = pathOf(uid, id);
    const op = target + "/lifecycle/a_" + request.operationId;
    const signature = JSON.stringify([mode, request.base, "trashId" in request ? request.trashId : ""]);
    const result = await this.scores.db.atomic(async tx => {
      await assertOpen(tx, uid);
      const raw = await tx.read(target);
      if (!raw) missing();
      const item = storedScore.parse(raw);
      const now = this.now();
      if (item.id !== id || item.trash?.purge || (item.trash && item.trash.expiresAt <= now)) missing();
      const previous = await tx.read(op);
      if (previous) {
        const attempt = action.parse(previous);
        if (attempt.signature !== signature) changed();
        return { receipt: attempt.receipt, retired: [] };
      }
      if (request.base !== item.revision) changed();
      const head = scoreItem.parse(item);
      if (mode === "recover") {
        if (!item.trash) missing();
        if (!("trashId" in request) || item.trash.trashId !== request.trashId) changed();
        const { trash, ...active } = item;
        tx.write(target, active);
        tx.write(op, { signature, receipt: head });
        return { receipt: head, retired: [] };
      }
      if (item.trash) changed();
      const trash = { trashId: randomUUID(), deletedAt: now, expiresAt: now + retention };
      const receipt = { ...head, ...trash };
      const retired = await this.jobs.retire(tx, uid, id);
      tx.write(target, { ...item, trash });
      tx.write(op, { signature, receipt });
      return { receipt, retired };
    });
    await this.jobs.sweep(uid, result.retired);
    return result.receipt;
  }

  async discard(uid: string, id: string, input: unknown) {
    const checked = discard.safeParse(input);
    if (!checked.success) invalid();
    await this.purge(uid, id, checked.data.trashId, checked.data.base);
    return { discarded: true, id };
  }

  // Manter o marcador fora das subcoleções removidas. Após uma falha
  // parcial a obra continua bloqueada até concluir o descarte.
  private async purge(uid: string, id: string, trashId: string, revision?: number) {
    const target = pathOf(uid, id);
    const db = this.scores.db;
    if (!db.eraseCollection) unavailable();
    const token = randomUUID();
    const claimed = await db.atomic(async tx => {
      if (!tx.remove) unavailable();
      await assertOpen(tx, uid);
      const raw = await tx.read(target);
      const item = raw ? storedScore.parse(raw) : undefined;
      const trash = item?.trash;
      const now = this.now();
      if (!item || !trash || item.id !== id) {
        if (revision !== undefined) missing();
        return false;
      }
      if (trash.trashId !== trashId || (revision !== undefined && item.revision !== revision) ||
          (trash.purge && trash.purge.until > now)) {
        if (revision !== undefined) changed();
        return false;
      }
      if (revision === undefined && !trash.purge && trash.expiresAt > now) return false;
      const purge = { token, until: now + 600_000 };
      tx.write(target, { ...item, trash: { ...trash, purge } });
      return true;
    });
    if (!claimed) return;
    const finish = (success: boolean) => db.atomic(async tx => {
      await assertOpen(tx, uid);
      const raw = await tx.read(target);
      if (!raw) return;
      const item = storedScore.parse(raw);
      if (item.trash?.purge?.token !== token || !tx.remove) unavailable();
      if (success) tx.remove(target);
      else tx.write(target, { ...item, trash: { ...item.trash, purge: { token, until: 0 } } });
    });
    try {
      await this.jobs.sweep(uid);
      for (const collection of ["revisions", "operations", "lifecycle"]) {
        const item = storedScore.parse(await db.read(target));
        if (item.trash?.purge?.token !== token || item.trash.purge.until <= this.now()) unavailable();
        await db.eraseCollection(target + "/" + collection);
      }
      await finish(true);
    } catch {
      await finish(false).catch(() => undefined);
      unavailable();
    }
  }
}
