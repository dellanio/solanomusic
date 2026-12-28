import { initializeApp } from "firebase-admin/app";
import { configuration } from "./http";
import { firebaseApi } from "./firebase";
import { printRevision } from "./jobs/press";
import { serverRenderers } from "./jobs/render";

const { projectId, origins, host, port } = configuration(process.env);
const server = firebaseApi(initializeApp({ projectId }), origins, { renderers: { ...serverRenderers, pdf:printRevision } });
server.listen(port, host);
process.once("SIGTERM", () => server.close());
