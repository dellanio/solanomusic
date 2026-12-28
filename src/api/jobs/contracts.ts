import { z } from "zod";
import { writeProject, type Project } from "../../core/archive";
import { identifier } from "../../core/model";
import { midiBytes } from "../../core/play/midi";
import type { Mix } from "../../core/play/mix";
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
    view?: "concert" | "written";
    allowSubstitutes?: boolean;
    mix?: Mix;
    scope?: "full" | "current";
  };
};

type Output = Uint8Array | { bytes: Uint8Array; warnings?: string[] };
export type Renderer = (
  project: Project, request: ExportRequest, signal: AbortSignal,
) => Output | Promise<Output>;

export interface JobOptions {
  renderers?: Partial<Record<Format, Renderer>>;
  ttlMs?: number;
  timeoutMs?: number;
  maxPending?: number;
  maxBytes?: number;
  now?: () => number;
}

export const media: Record<Format, [string, string]> = {
  solano: ["application/octet-stream", "solano"],
  midi: ["audio/midi", "mid"],
  musicxml: ["application/vnd.recordare.musicxml+xml", "musicxml"],
  mxl: ["application/vnd.recordare.musicxml", "mxl"],
  pdf: ["application/pdf", "pdf"],
  mp3: ["audio/mpeg", "mp3"],
};

const strip = z.object({
  solo: z.boolean().optional(),
  mute: z.boolean().optional(),
  volume: z.number().min(0).max(1).optional(),
  pan: z.number().min(-1).max(1).optional(),
  instrument: identifier.optional(),
}).strict();

const input = z.object({
  scoreId: identifier,
  revisionId: z.number().int().positive().safe(),
  operationId: identifier,
  format: formats,
  parts: z.array(identifier).max(64).default([]),
  options: z.object({
    linear: z.boolean().optional(),
    view: z.enum(["concert", "written"]).optional(),
    allowSubstitutes: z.boolean().optional(),
    mix: z.record(identifier.refine(key => key !== "__proto__"), strip).optional(),
    scope: z.enum(["full", "current"]).optional(),
  }).strict().default({}),
}).strict();

export const requestLimit = 16 * 1024;
export function parseRequest(value: unknown): ExportRequest {
  const result = input.safeParse(value);
  if (!result.success) throw new ApiError(422, "Confira a revisão, o formato e as opções de exportação.");
  const { parts, options } = result.data;
  if (parts.length !== new Set(parts).size) throw new ApiError(422, "Escolha cada parte uma única vez.");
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
  if (request.format === "solano" && request.parts.length) {
    throw new ApiError(422, "O projeto editável reúne todas as partes da revisão.");
  }
}

export const defaults: Partial<Record<Format, Renderer>> = {
  solano: project => writeProject(project),
  midi(project, request) {
    const options = { linear: request.options.linear ?? false, parts: request.parts };
    return midiBytes(project, options);
  },
};
