import { strToU8, unzipSync, zipSync } from "fflate";
import { z } from "zod";
import { identifier, parseScore } from "./model";

const names = ["score.json", "layouts.json", "instruments.json"] as const;
const maxBytes = 8 * 1024 * 1024;
const decoder = new TextDecoder("utf-8", { fatal: true });

const profile = z.object({
  id: identifier, name: z.string().min(1).max(200),
  writtenOffset: z.number().int().min(-48).max(48),
}).strict();
const layout = z.object({
  view: z.enum(["concert", "written"]), breaks: z.array(identifier),
}).strict();
const projectSchema = z.object({
  score: z.unknown(), instruments: z.array(profile).min(1), layouts: layout,
}).strict();
const digest = z.object({
  size: z.number().int().nonnegative().max(maxBytes),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
}).strict();
const manifest = z.object({
  schemaVersion: z.literal(1),
  files: z.object({ "score.json": digest, "layouts.json": digest, "instruments.json": digest }).strict(),
}).strict();

export function parseProject(value: unknown) {
  const data = projectSchema.parse(value);
  const score = parseScore(data.score);
  const ids = new Set(data.instruments.map(item => item.id));
  if (ids.size !== data.instruments.length || score.parts.some(part => !ids.has(part.instrumentId))) {
    throw new Error("Vínculo de instrumento inválido.");
  }
  const measures = new Set(score.parts.flatMap(part => part.measures.map(m => m.id)));
  const breaks = data.layouts.breaks;
  if (new Set(breaks).size !== breaks.length || breaks.some(id => !measures.has(id))) {
    throw new Error("Quebra de sistema inválida.");
  }
  return { ...data, score };
}

export type Project = ReturnType<typeof parseProject>;
type ReadResult =
  | { status: "ok"; project: Project }
  | { status: "unsupported"; bytes: Uint8Array; message: string };

async function sha256(bytes: Uint8Array) {
  const hash = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, "0")).join("");
}

function encode(value: unknown) {
  return strToU8(JSON.stringify(value));
}

/** O primeiro formato usa ZIP sem compactação para limitar o custo de leitura. */
export async function writeProject(value: unknown): Promise<Uint8Array> {
  const project = parseProject(value);
  const payload = {
    "score.json": encode(project.score),
    "layouts.json": encode(project.layouts),
    "instruments.json": encode(project.instruments),
  };
  const files: Record<string, z.infer<typeof digest>> = {};
  for (const name of names) {
    const bytes = payload[name];
    files[name] = { size: bytes.length, sha256: await sha256(bytes) };
  }
  const bytes = zipSync({ "manifest.json": encode({ schemaVersion: 1, files }), ...payload }, { level: 0 });
  if (bytes.length > maxBytes) throw new Error("O projeto ultrapassa 8 MiB.");
  return bytes;
}

function decode(bytes: Uint8Array): unknown {
  return JSON.parse(decoder.decode(bytes));
}

export async function readProject(bytes: Uint8Array): Promise<ReadResult> {
  if (bytes.length < 22 || bytes.length > maxBytes) throw new Error("Tamanho de projeto inválido.");
  const allowed = new Set<string>(["manifest.json", ...names]);
  const seen = new Set<string>();
  let total = 0;
  let unknownEntries = false;
  const entries = unzipSync(bytes, {
    filter(entry) {
      total += entry.originalSize;
      if (seen.size >= 64 || seen.has(entry.name) || total > maxBytes) {
        throw new Error("Estrutura ZIP inválida.");
      }
      seen.add(entry.name);
      // Nunca extrair arquivos desconhecidos. Uma versão futura pode ter outro inventário.
      if (!allowed.has(entry.name)) {
        unknownEntries = true;
        return false;
      }
      if (entry.compression !== 0 || entry.size !== entry.originalSize) {
        throw new Error("Entrada ZIP inválida ou incompatível.");
      }
      return true;
    },
  });
  const header = entries["manifest.json"];
  if (!header || header.length > 16384) throw new Error("Manifesto ausente ou grande demais.");
  const raw = decode(header);
  const { schemaVersion } = z.object({ schemaVersion: z.number().int().positive().safe() }).parse(raw);
  if (schemaVersion !== 1) {
    return { status: "unsupported", bytes: bytes.slice(),
      message: "Versão " + schemaVersion + " incompatível. Arquivo original preservado." };
  }

  if (unknownEntries) throw new Error("Arquivo inesperado no formato 1.");
  const { files } = manifest.parse(raw);
  for (const name of names) {
    const entry = entries[name];
    if (!entry || entry.length !== files[name].size || await sha256(entry) !== files[name].sha256) {
      throw new Error("Falha de integridade em " + name);
    }
  }
  const project = parseProject({
    score: decode(entries["score.json"]!),
    layouts: decode(entries["layouts.json"]!),
    instruments: decode(entries["instruments.json"]!),
  });
  return { status: "ok", project };
}
