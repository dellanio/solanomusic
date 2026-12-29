import { Worker } from "node:worker_threads";
import type { Project } from "../../core/archive";
import { missingTrack } from "../../workers/audio/tracks";
import { resolveMix } from "../../core/play/mix";
import { ApiError } from "../scores";
import type { ExportRequest, Format, Renderer, Rendered } from "./contracts";

function validateAudio(project: Project, request: ExportRequest) {
  if (!request.options.allowSubstitutes) throw new ApiError(422, "Confirme os timbres de síntese aproximada.");
  const tracks = resolveMix(project, request.options.mix, request.options.scope, request.parts);
  if (!tracks.length) throw new ApiError(422, "Confira os solos, os mudos e os volumes desta mistura.");
  let missing;
  try { missing = missingTrack(project, request.options, tracks); }
  catch { throw new ApiError(422, "Confira o trecho e a ordem de execução."); }
  if (missing) {
    throw new ApiError(422, "Há partes sem timbre. Escolha um substituto ou silencie essas partes.");
  }
}

async function threaded(project: Project, request: ExportRequest, signal: AbortSignal): Promise<Rendered> {
  signal.throwIfAborted();
  // Cada exportação recebe uma cópia do projeto. Nunca propagar credenciais, o UID,
  // argumentos do processo HTTP ou mensagens de diagnóstico dos módulos externos.
  const worker = new Worker(new URL("./entry.ts", import.meta.url), {
    workerData: { project, request },
    env: { NODE_ENV: "production" },
    execArgv: [], stdout: true, stderr: true,
    resourceLimits: { maxOldGenerationSizeMb: 192, maxYoungGenerationSizeMb: 24, stackSizeMb: 4 },
  });
  worker.stdout?.resume();
  worker.stderr?.resume();
  let stop: () => void;
  const result = new Promise<Rendered>((resolve, reject) => {
    const failed = () => reject(new Error("O processador não concluiu a entrega."));
    stop = () => reject(new DOMException("Exportação interrompida.", "AbortError"));
    signal.addEventListener("abort", stop, { once: true });
    worker.once("message", (file: Rendered | null) => {
      if (file?.bytes instanceof Uint8Array) resolve(file);
      else failed();
    });
    worker.once("error", failed);
    worker.once("exit", failed);
  });
  try {
    return await result;
  } finally {
    signal.removeEventListener("abort", stop!);
    await worker.terminate();
  }
}

const audio: Renderer = (project, request, signal) => threaded(project, request, signal);
audio.validate = validateAudio;
export const serverRenderers: Record<Exclude<Format, "pdf">, Renderer> = {
  solano: threaded,
  midi: threaded,
  musicxml: threaded,
  mxl: threaded,
  mp3: audio,
};
