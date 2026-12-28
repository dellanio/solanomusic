import { initializeApp } from "firebase-admin/app";
import { configuration } from "./http";
import { firebaseApi } from "./firebase";
import { serverRenderers } from "./jobs/render";

const { projectId, origins, host, port } = configuration(process.env);
const server = firebaseApi(initializeApp({ projectId }), origins, { renderers: { ...serverRenderers } });
server.listen(port, host);
process.once("SIGTERM", () => server.close());
