import { parentPort, workerData } from "node:worker_threads";
import { tsImport } from "tsx/esm/api";

// Entrada nativa do Node 24. Registrar a resolução TypeScript somente nesta tarefa.
if (!parentPort) throw new Error("Execute como processador da fila.");
try {
  const { dispatch } = await tsImport("./dispatch.ts", import.meta.url);
  const file = await dispatch(workerData.project, workerData.request);
  if (!file.bytes.length || file.bytes.length > 8 * 1024 * 1024) throw new Error("Tamanho da entrega inválido.");
  const bytes = Uint8Array.from(file.bytes);
  parentPort.postMessage({ bytes, warnings: file.warnings, mime: file.mime, name: file.name }, [bytes.buffer]);
} catch {
  parentPort.postMessage(null);
}
