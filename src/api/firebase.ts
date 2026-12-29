import type { App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldPath, getFirestore } from "firebase-admin/firestore";
import type { JobOptions } from "./jobs/start";
import { createApi } from "./http";
import { Scores, userPath, type Documents } from "./scores";

export function firebaseApi(app: App, origins: string[], options: JobOptions = {}) {
  const db = getFirestore(app);
  const auth = getAuth(app);
  const documents: Documents = {
    identity: {
      async active(uid) {
        try {
          return !(await auth.getUser(uid)).disabled;
        } catch (error) {
          if (error && typeof error === "object" && "code" in error && error.code === "auth/user-not-found")
            return false;
          throw error;
        }
      },
      remove: uid => auth.deleteUser(uid),
    },
    async read(path) {
      return (await db.doc(path).get()).data();
    },
    async list(path) {
      return (await db.collection(path).get()).docs.map((doc) => doc.data());
    },
    async findOperation(path, revision) {
      const result = await db.collection(path).where("revision", "==", revision).limit(1).get();
      const key = result.docs[0]?.id;
      return key?.startsWith("o_") ? key.slice(2) : undefined;
    },
    async eraseCollection(path) {
      await db.recursiveDelete(db.collection(path));
    },
    atomic(work) {
      return db.runTransaction((tx) =>
        work({
          async read(path) {
            return (await tx.get(db.doc(path))).data();
          },
          remove(path) {
            tx.delete(db.doc(path));
          },
          write(path, data) {
            tx.set(db.doc(path), data);
          },
        }),
      );
    },
  };
  const queueOptions: JobOptions = {
    async scanQueues(cursor, limit, now) {
      // O SDK gRPC pode rejeitar a inicialização fora da promessa de query.get().
      // Antecipar a autenticação aqui mantém a falha no ciclo recuperável da fila.
      // A dupla de emuladores locais não usa credenciais administrativas.
      if (!process.env.FIRESTORE_EMULATOR_HOST) {
        const credential = app.options.credential;
        if (!credential) throw new Error("A fila aguarda autenticação do serviço.");
        await credential.getAccessToken();
      }
      // Projetar apenas o próximo instante de trabalho e o caminho.
      // A paginação inclui filas sem marcador criadas pela versão anterior.
      let query = db.collectionGroup("jobQueues").orderBy(FieldPath.documentId())
        .select("nextAt").limit(limit);
      if (cursor) query = query.startAfter(db.doc(cursor));
      const page = await query.get();
      const owners: string[] = [];
      for (const doc of page.docs) {
        const nextAt = doc.get("nextAt");
        if (typeof nextAt === "number" && nextAt > now) continue;
        const match = /^solanoUsers\/u_([A-Za-z0-9_-]+)\/jobQueues\/exports$/.exec(doc.ref.path);
        if (!match) continue;
        const uid = Buffer.from(match[1]!, "base64url").toString("utf8");
        if (uid && userPath(uid) + "/jobQueues/exports" === doc.ref.path) owners.push(uid);
      }
      return { owners, ...(page.size === limit ? { cursor: page.docs.at(-1)!.ref.path } : {}) };
    },
    watchQueue(uid, changed, lost) {
      return db.doc(userPath(uid) + "/jobQueues/exports").onSnapshot(doc => changed(doc.data()), lost);
    },
    ...options,
  };
  return createApi(new Scores(documents, options.now), origins,
    (token) => auth.verifyIdToken(token, true), queueOptions);
}
