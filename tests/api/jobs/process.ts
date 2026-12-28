import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { initializeApp, deleteApp } from "firebase-admin/app";
import { firebaseApi } from "../../../src/api/firebase";
import { configuration } from "../../../src/api/http";

// Somente um processo filho da prova local, sem credenciais ou dados do host.
const config = configuration(process.env);
if (!process.send || config.host !== "127.0.0.1" || !config.projectId.startsWith("demo-"))
  throw new Error("A prova da fila exige os emuladores de controle.");
const app = initializeApp({ projectId: config.projectId });
let release!: () => void;
const gate = new Promise<void>(resolve => { release = resolve; });
const api = firebaseApi(app, config.origins, { renderers: {
  mp3: async (_, request, signal) => {
    if (request.operationId === "primeiro") {
      signal.addEventListener("abort", () => process.send?.("stopping"), { once: true });
      process.send?.("started");
      await gate;
      return Uint8Array.of(1);
    }
    return Uint8Array.of(2);
  },
} });

async function stop() {
  release();
  if (api.listening) {
    const closed = once(api, "close");
    api.close();
    api.closeAllConnections();
    await closed;
  }
  await deleteApp(app);
}
process.on("message", message => {
  if (message === "release") release();
});
process.once("disconnect", () => void stop());
api.listen(0, config.host);
await once(api, "listening");
process.send((api.address() as AddressInfo).port);
