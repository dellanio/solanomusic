import { initializeApp } from "firebase-admin/app";
import { configuration } from "./http";
import { firebaseApi } from "./firebase";

const { projectId, origins, host, port } = configuration(process.env);
const server = firebaseApi(initializeApp({ projectId }), origins);
server.listen(port, host);
process.once("SIGTERM", () => server.close());
