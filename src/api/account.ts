import { z } from "zod";
import { ApiError, userPath, type Documents } from "./scores";
import type { Jobs } from "./jobs/start";

export type Identity = {
  uid: string;
  email?: string | undefined;
  auth_time?: number | undefined;
  firebase: { sign_in_provider: string };
};

export function accountInfo({ uid, email }: Identity) {
  return { id: uid, email: email ?? "", provider: "google.com" };
}

const confirmation = z.object({ confirm: z.literal("ENCERRAR") }).strict();
function unavailable(): never {
  throw new ApiError(503, "Encerramento incompleto. Entre na mesma conta e tente novamente.");
}

export class Accounts {
  constructor(private readonly db: Documents, private readonly jobs: Jobs,
    private readonly now: () => number = Date.now) {}

  async close(identity: Identity, input: unknown) {
    if (!confirmation.safeParse(input).success)
      throw new ApiError(400, "Confirme o encerramento da conta.");
    // A renovação automática do token não renova auth_time.
    const { uid, auth_time } = identity;
    const age = Math.floor(this.now() / 1000) - (auth_time ?? 0);
    if (!Number.isSafeInteger(auth_time) || !auth_time || age < -30 || age > 300)
      throw new ApiError(428, "Entre novamente com a mesma conta Google para concluir.");
    const root = userPath(uid);
    const db = this.db;
    if (!db.identity || !db.eraseCollection) unavailable();
    try {
      const retired = await db.atomic(async tx => {
        if (!tx.remove) unavailable();
        // Um segundo pedido pode retomar o mesmo descarte. Grave o marcador
        // junto com a invalidação da fila, antes de remover qualquer dado.
        await tx.read(root);
        const ids = await this.jobs.retire(tx, uid);
        tx.write(root, { closing: true });
        return ids;
      });
      await this.jobs.sweep(uid, retired);
      for (const name of ["scores", "exports", "jobQueues"])
        await db.eraseCollection(root + "/" + name);
      await db.identity.remove(uid);
      await db.atomic(async tx => {
        if (!tx.remove) unavailable();
        tx.remove(root);
      });
      return { closed: true };
    } catch {
      // Enquanto a identidade existir, uma nova autenticação pode concluir a
      // operação. Dados parciais continuam inacessíveis nesse intervalo.
      unavailable();
    }
  }
}
