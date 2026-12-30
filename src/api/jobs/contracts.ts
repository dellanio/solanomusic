import { z } from "zod";
import { writeProject, type Project } from "../../core/archive";
import { identifier } from "../../core/model";
import { midiBytes, midiNotice } from "../../core/play/midi";
import { midiArtifact } from "../../workers/export/midi";
import { selectedMp3Clicks, type Mix, type Mp3Clicks } from "../../core/play/mix";
import { ApiError } from "../scores";

const formats = z.enum(["solano", "midi", "musicxml", "mxl", "pdf", "mp3"]);
export type Format = z.infer<typeof formats>;
export type ExportRequest = {
  scoreId: string;
  revisionId: number;
  operationId: string;
  format: Format;
  parts: string[];
  options: {
    linear?: boolean;
    startMeasure?: number;
    endMeasure?: number;
    view?: "concert" | "written";
    allowSubstitutes?: boolean;
    mp3Clicks?: Mp3Clicks;
    midiGroups?: boolean;
    mix?: Mix;
    scope?: "full" | "current";
  };
};

export type Rendered = { bytes: Uint8Array; warnings?: string[]; name?: string; mime?: string };
type Output = Uint8Array | Rendered;
export interface Renderer {
  (project: Project, request: ExportRequest, signal: AbortSignal): Output | Promise<Output>;
  validate?(project: Project, request: ExportRequest): void;
}

export interface JobOptions {
  renderers?: Partial<Record<Format, Renderer>>;
  ttlMs?: number;
  timeoutMs?: number;
  maxPending?: number;
  maxBytes?: number;
  now?: () => number;
  scanQueues?(cursor: string | undefined, limit: number, now: number): Promise<{ owners: string[]; cursor?: string }>;
  watchQueue?(uid: string, changed: (data: unknown) => void, lost: () => void): () => void;
}

export const media: Record<Format, [string, string]> = {
  solano: ["application/octet-stream", "solano"],
  midi: ["audio/midi", "mid"],
  musicxml: ["application/vnd.recordare.musicxml+xml", "musicxml"],
  mxl: ["application/vnd.recordare.musicxml", "mxl"],
  pdf: ["application/pdf", "pdf"],
  mp3: ["audio/mpeg", "mp3"],
};

/** O nome sugerido nunca pode alterar o caminho, o cabeçalho ou o formato da resposta. */
export function prepareFile(request: ExportRequest, jobId: string, file: Rendered) {
  const { bytes, mime, name } = file;
  const [type, ext] = media[request.format];
  const grouped = request.format === "midi" && request.options.midiGroups === true;
  const mayBundle = grouped || ["musicxml", "mxl", "pdf"].includes(request.format);
  const zip = bytes[0] === 80 && bytes[1] === 75 && bytes[2] === 3 && bytes[3] === 4;
  if (request.format === "midi" && zip && !grouped) throw new Error("ZIP MIDI sem autorização.");
  const bundle = mayBundle && zip && (request.format !== "mxl" || mime === "application/zip");
  if (mime && mime !== (bundle ? "application/zip" : type)) {
    throw new Error("O tipo do resultado não corresponde ao pedido.");
  }
  const extension = bundle ? "zip" : ext;
  const revision = "r" + request.revisionId;
  const stem = name?.replace(/\.[^.]*$/, "").normalize("NFD").replace(/\p{M}/gu, "")
    .replaceAll("♭", "b").replace(/[^A-Za-z0-9_-]+/g, " ").trim().slice(0, 110).trim();
  const base = stem ? (stem.endsWith(revision) ? stem : stem + " " + revision) : "solano-" + revision + "-" + jobId;
  return { bytes: Uint8Array.from(bytes), filename: base + "." + extension, bundle };
}

const strip = z.object({
  solo: z.boolean().optional(),
  mute: z.boolean().optional(),
  volume: z.number().min(0).max(1).optional(),
  pan: z.number().min(-1).max(1).optional(),
  instrument: identifier.optional(),
}).strict();

// O Zod 4 descarta a chave reservada antes de validar as chaves de record.
// Rejeitar a entrada original evita confirmar uma mixagem diferente da enviada.
const mixChannels = z.unknown()
  .refine(value => value == null || !Object.hasOwn(value, "__proto__"))
  .pipe(z.record(identifier, strip));

const input = z.object({
  scoreId: identifier,
  revisionId: z.number().int().positive().safe(),
  operationId: identifier,
  format: formats,
  parts: z.array(identifier).max(64).default([]),
  options: z.object({
    linear: z.boolean().optional(),
    startMeasure: z.number().int().nonnegative().safe().optional(),
    endMeasure: z.number().int().nonnegative().safe().optional(),
    view: z.enum(["concert", "written"]).optional(),
    allowSubstitutes: z.boolean().optional(),
    midiGroups: z.boolean().optional(),
    mp3Clicks: z.object({
      countIn: z.boolean().optional(),
      metronome: z.boolean().optional(),
    }).strict().optional(),
    mix: mixChannels.optional(),
    scope: z.enum(["full", "current"]).optional(),
  }).strict().default({}),
}).strict();

export const requestLimit = 16 * 1024;
export function parseRequest(value: unknown): ExportRequest {
  const result = input.safeParse(value);
  if (!result.success) throw new ApiError(422, "Confira a revisão, o formato e as opções de exportação.");
  const { parts, options } = result.data;
  if (parts.length !== new Set(parts).size) throw new ApiError(422, "Escolha cada parte uma única vez.");
  if (options.midiGroups !== undefined) {
    if (result.data.format !== "midi") throw new ApiError(422, "Os conjuntos de canais exigem MIDI.");
    if (!options.midiGroups) delete options.midiGroups;
  }
  if (options.mp3Clicks) {
    if (result.data.format !== "mp3") throw new ApiError(422, "A contagem e o metrônomo exigem MP3.");
    const clicked = selectedMp3Clicks(options.mp3Clicks);
    delete options.mp3Clicks;
    Object.assign(options, clicked);
  }
  if (options.mix) {
    const keys = Object.keys(options.mix).sort();
    if (keys.length > 64) throw new ApiError(422, "Selecione até 64 canais de mixagem.");
    // A ordem das chaves de um objeto JSON não indica uma alteração da mistura.
    options.mix = Object.fromEntries(keys.map(key => [key, options.mix![key]!]));
  }
  // Sem chaves opcionais com valor undefined. A mesma forma é usada na comparação idempotente.
  const encoded = JSON.stringify(result.data);
  if (Buffer.byteLength(encoded) > requestLimit) throw new ApiError(413, "Pedido de exportação muito grande.");
  return JSON.parse(encoded) as ExportRequest;
}

export function validateScope(project: Project, request: ExportRequest) {
  const parts = new Set(project.score.parts.map(p => p.id));
  const instruments = new Set(project.instruments.map(i => i.id));
  if (request.parts.some(id => !parts.has(id))) throw new ApiError(422, "Parte ausente nesta revisão.");
  for (const [id, settings] of Object.entries(request.options.mix ?? {})) {
    if (!parts.has(id) || (settings.instrument && !instruments.has(settings.instrument))) {
      throw new ApiError(422, "A mistura contém uma parte ou um instrumento ausente na revisão.");
    }
  }
  const { startMeasure, endMeasure } = request.options;
  if (startMeasure !== undefined || endMeasure !== undefined) {
    const last = project.score.parts[0]!.measures.length - 1;
    if (request.format !== "midi" && request.format !== "mp3") {
      throw new ApiError(422, "A seleção de compassos exige MIDI ou MP3.");
    }
    if ((startMeasure ?? 0) > (endMeasure ?? last) || (endMeasure ?? last) > last) {
      throw new ApiError(422, "Confira o primeiro e o último compasso do trecho nesta revisão.");
    }
  }
  if (request.format === "midi" && !request.options.midiGroups) {
    let notice;
    try { notice = midiNotice(project, { ...request.options, parts: request.parts }); }
    catch { throw new ApiError(422, "Confira o trecho e a ordem de execução."); }
    if (notice) throw new ApiError(422, "Autorize os conjuntos MIDI em ZIP ou escolha menos partes.");
  }
  if (request.format === "solano" && request.parts.length) {
    throw new ApiError(422, "O projeto editável reúne todas as partes da revisão.");
  }
}

export const defaults: Partial<Record<Format, Renderer>> = {
  solano: project => writeProject(project),
  midi(project, request) {
    const { startMeasure, endMeasure, linear = false } = request.options;
    const options = {
      linear, parts: request.parts,
      ...(startMeasure === undefined ? {} : { startMeasure }),
      ...(endMeasure === undefined ? {} : { endMeasure }),
    };
    if (!request.options.midiGroups) return midiBytes(project, options);
    const selection = request.parts.length === 1 ? { partId:request.parts[0]! } : { allParts:request.parts.length > 1 };
    return midiArtifact({
      project, revision:request.revisionId, requestId:request.operationId,
      options:{ format:"midi", midiGroups:true, ...selection },
    }, options);
  },
};
