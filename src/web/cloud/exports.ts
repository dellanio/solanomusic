import { z } from "zod";
import { selectedMp3Clicks } from "../../core/play/mix";
import { midiNotice } from "../../core/play/midi";
import { identifier } from "../../core/model";
import { artifact, mediaTypes, type Artifact, type Frozen } from "../../workers/export/frozen";
import { ApiFailure, type CloudApi } from "./client";

const receipt = z.object({
  jobId: z.string().uuid(), scoreId: identifier, revisionId: z.number().positive().int().safe(),
  format: z.string(), parts: z.array(identifier).max(64),
  status: z.enum(["queued", "processing", "ready", "cancelled", "failed"]),
  expiresAt: z.number().positive().int().safe(), stage: z.string().max(80),
  warnings: z.array(z.string().max(240)).max(8),
  name: z.string().max(160).regex(/^[A-Za-z0-9 _-]+\.[a-z0-9]+$/).optional(),
  mime: z.string().optional(), download: z.string().optional(),
}).strict();

const strip = z.object({
  solo: z.boolean().optional(), mute: z.boolean().optional(),
  volume: z.number().min(0).max(1).optional(), pan: z.number().min(-1).max(1).optional(),
  instrument: identifier.optional(),
}).strict();

function order({ project, options, revision, requestId }: Frozen) {
  const { format, partId, allParts, scope, startMeasure, endMeasure } = options;
  const ids = project.score.parts.map(part => part.id);
  if (!Number.isSafeInteger(revision) || revision < 1) {
    throw new Error("Sincronize a revisão com a conta antes de exportar.");
  }
  if ((partId !== undefined && (!ids.includes(partId) || format === "solano")) ||
      (allParts && (format !== "pdf" || partId !== undefined || ids.length < 2 || ids.length > 64))) {
    throw new Error("Confira a seleção de partes desta revisão.");
  }
  const parts = allParts ? ids : partId ? [partId] : [];
  const audio = format === "midi" || format === "mp3";
  const last = project.score.parts[0]!.measures.length - 1;
  if (startMeasure !== undefined || endMeasure !== undefined) {
    const start = startMeasure ?? 0, end = endMeasure ?? last;
    if (!audio || !Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start > end || end > last) {
      throw new Error("Confira os compassos do trecho desta revisão.");
    }
  }
  if (format === "mp3" && options.allowSubstitutes !== true) {
    throw new Error("Confirme os timbres aproximados antes de exportar.");
  }

  const mix = audio && scope === "current" ? options.mix : undefined;
  if (mix) {
    const channels = Object.entries(mix);
    if (channels.length > 64 || channels.some(([id, settings]) =>
      !ids.includes(id) || !strip.safeParse(settings).success ||
      (settings.instrument && !project.instruments.some(i => i.id === settings.instrument)))) {
      throw new Error("A mistura não corresponde às partes desta revisão.");
    }
  }
  const midiGroups = format === "midi" && options.midiGroups === true &&
    Boolean(midiNotice(project, { ...options, parts }));
  const request = {
    scoreId: identifier.parse(project.score.id), revisionId: revision, operationId: identifier.parse(requestId),
    format, parts,
    options: audio ? {
      scope, mix, linear: options.linear, startMeasure, endMeasure,
      ...(midiGroups ? { midiGroups: true } : {}),
      ...(format === "mp3" ? { allowSubstitutes: true, ...selectedMp3Clicks(options.mp3Clicks) } : {}),
    } : format === "solano" ? {} : { view: project.layouts.view },
  };
  if (new TextEncoder().encode(JSON.stringify(request)).byteLength > 16 * 1024) {
    throw new Error("O pedido excede 16 KiB. Simplifique a seleção ou a mistura.");
  }
  const bundle = midiGroups || (format === "pdf" && parts.length > 1) ||
    ((format === "musicxml" || format === "mxl") && project.layouts.breaks.length > 1);
  return { request, media: mediaTypes[bundle ? "zip" : format] };
}

function expired() {
  return new Error("A entrega expirou ou foi removida. Faça um novo pedido.");
}

function wait(ms: number, signal: AbortSignal) {
  signal.throwIfAborted();
  return new Promise<void>((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, ms);
    signal.addEventListener("abort", abort, { once: true });
  });
}

/** Usa a revisão persistida da conta, sem enviar a partitura nem a identidade do titular. */
export async function exportFromAccount(
  api: CloudApi, frozen: Frozen, signal: AbortSignal, stage: (text: string) => void,
): Promise<Artifact> {
  signal.throwIfAborted();
  const { request, media: [mime, extension] } = order(frozen);
  const { operationId, scoreId, revisionId, format, parts } = request;
  let jobId: string | undefined;
  let expiresAt: number | undefined;
  let delay = 250;
  stage("Enviando o pedido à fila");
  signal.throwIfAborted();
  try {
    // Precisamos da resposta do POST para remover até um pedido cancelado durante a aceitação.
    let data = await api.submitExport(request);
    for (;;) {
      const result = receipt.safeParse(data);
      if (!result.success) throw new ApiFailure(502);
      const job = result.data;
      if ((jobId && jobId !== job.jobId) || (expiresAt && expiresAt !== job.expiresAt) ||
          job.scoreId !== scoreId || job.revisionId !== revisionId || job.format !== format ||
          job.parts.length !== parts.length || parts.some((part, i) => part !== job.parts[i])) {
        throw new ApiFailure(502);
      }
      jobId = job.jobId;
      expiresAt = job.expiresAt;
      signal.throwIfAborted();
      if (expiresAt <= Date.now()) throw expired();
      if (job.status === "cancelled") throw new DOMException("Exportação cancelada.", "AbortError");
      if (job.status === "failed") throw new Error(job.warnings[0] || "A exportação falhou. Faça um novo pedido.");
      if (job.status === "ready") {
        const { name, warnings } = job;
        const suffix = "r" + revisionId;
        const fallback = "solano-" + suffix + "-" + jobId + "." + extension;
        if (!name || (name !== fallback && !name.endsWith(" " + suffix + "." + extension)) ||
            job.mime !== mime || job.download !== "/jobs/" + jobId + "/download") {
          throw new ApiFailure(502);
        }
        stage("Baixando o arquivo da conta");
        const bytes = await api.downloadExport(jobId, name, mime, signal);
        signal.throwIfAborted();
        if (expiresAt <= Date.now()) throw expired();
        // O serviço mínimo identifica a resposta pelo job. O músico recebe
        // título, escopo e revisão também nesse caso, sem expor o ID do job.
        if (name === fallback) return artifact(frozen, bytes, warnings, extension === "zip");
        return { name, mime, bytes, warnings, scoreId, revision: revisionId, requestId: operationId };
      }
      stage(job.status === "queued" ? "Na fila" : "Processando");
      await wait(Math.min(delay, expiresAt - Date.now()), signal);
      if (expiresAt <= Date.now()) throw expired();
      data = await api.exportStatus(jobId, signal);
      delay = Math.min(2000, delay * 2);
    }
  } catch (error) {
    if (signal.aborted) {
      // O DELETE tem prazo próprio. A API continua vinculada à mesma sessão.
      if (jobId) void api.cancelExport(jobId).catch(() => {});
      signal.throwIfAborted();
    }
    if (jobId && error instanceof ApiFailure && error.status === 404) throw expired();
    throw error;
  }
}
