import type { App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import type { JobOptions } from "./jobs/start";
import { createApi } from "./http";
import { Scores, type Documents } from "./scores";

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
  return createApi(new Scores(documents, options.now), origins, (token) => auth.verifyIdToken(token, true), options);
}
