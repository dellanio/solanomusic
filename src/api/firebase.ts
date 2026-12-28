import type { App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { createApi } from "./http";
import { Scores, type Documents } from "./scores";

export function firebaseApi(app: App, origins: string[]) {
  const db = getFirestore(app);
  const auth = getAuth(app);
  const documents: Documents = {
    async read(path) {
      return (await db.doc(path).get()).data();
    },
    async list(path) {
      return (await db.collection(path).get()).docs.map((doc) => doc.data());
    },
    atomic(work) {
      return db.runTransaction((tx) =>
        work({
          async read(path) {
            return (await tx.get(db.doc(path))).data();
          },
          write(path, data) {
            tx.set(db.doc(path), data);
          },
        }),
      );
    },
  };
  return createApi(new Scores(documents), origins, (token) => auth.verifyIdToken(token, true));
}
