import { strToU8, unzipSync, zipSync } from "fflate";
import { z } from "zod";
import { identifier, parseScore, staffs, partFor, validateGrid } from "./model";
import { instrumentSchema } from "./instruments/profile";
import { tabPitch } from "./instruments/tab";
import { hitById } from "./instruments/kit";

const names = ["score.json", "layouts.json", "instruments.json"] as const;
const maxBytes = 8 * 1024 * 1024;
const decoder = new TextDecoder("utf-8", { fatal: true });

const override = z.object({
  partId: identifier.optional(),
  systemBreaks: z.array(identifier).optional(),
  pageBreaks: z.array(identifier).optional(),
  columns: z.number().int().min(1).max(16).optional(),
  paper: z.enum(["A4","Carta"]).optional(),
  landscape: z.boolean().optional(),
  margin: z.number().min(5).max(40).optional(),
  staffSize: z.number().min(4).max(10).optional(),
  staffGap: z.number().min(0).max(20).optional(),
  systemGap: z.number().min(0).max(35).optional(),
  showTab: z.boolean().optional(),
  hideEmpty: z.boolean().optional(),
  hideNumbers: z.boolean().optional(),
  heading: z.string().max(120).optional(),
  footer: z.string().max(120).optional(),
}).strict();
export type Override = z.infer<typeof override>;

const layout = z.object({
  overrides: z.array(override).optional(),
  composer: z.string().max(120).optional(),
  arranger: z.string().max(120).optional(),
  bpm: z.number().int().min(20).max(320).optional(),
  view: z.enum(["concert", "written"]), breaks: z.array(identifier),
}).strict();
const projectSchema = z.object({
  score: z.unknown(), instruments: z.array(instrumentSchema).min(1), layouts: layout,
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
  validateGrid(score);
  const ids = new Set(data.instruments.map(item => item.id));
  if (ids.size !== data.instruments.length || score.parts.some(part => !ids.has(part.instrumentId))) {
    throw new Error("Vínculo de instrumento inválido.");
  }
  const profiles = new Map(data.instruments.map(profile => [profile.id, profile]));
  for (const staff of staffs(score)) {
    const profile = profiles.get(partFor(score, staff.id).instrumentId)!;
    for (const measure of staff.measures) for (const voice of measure.voices) {
      for (const note of voice.events) {
        if (note.kind !== "note") continue;
        if (note.tab && (note.hit || tabPitch(profile, note.tab) !== note.midi))
          throw new Error("Corda e casa incompatíveis com a nota.");
        if (note.hit) {
          const hit = hitById(profile, note.hit);
          if (!hit || hit.midi !== note.midi || hit.head !== (note.head ?? "normal"))
            throw new Error("Golpe incompatível com o mapa de percussão.");
        }
      }
    }
  }
  const measures = new Set(staffs(score).flatMap(staff => staff.measures.map(m => m.id)));
  const breaks = data.layouts.breaks;
  if (new Set(breaks).size !== breaks.length || breaks.some(id => !measures.has(id))) {
    throw new Error("Quebra de sistema inválida.");
  }
  const owners = new Set<string | undefined>();
  for (const item of data.layouts.overrides ?? []) {
    if (owners.has(item.partId)) throw new Error("Diagramação repetida.");
    owners.add(item.partId);
    const part = item.partId ? score.parts.find(p => p.id === item.partId) : score.parts[0];
    if (!part) throw new Error("Parte de diagramação inexistente.");
    const allowed = new Set(part.measures.map(m => m.id));
    for (const list of [item.systemBreaks ?? [], item.pageBreaks ?? []]) {
      if (new Set(list).size !== list.length || list.some(id => !allowed.has(id)))
        throw new Error("Quebra inválida nesta parte.");
    }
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

export async function readProject(input: Uint8Array): Promise<ReadResult> {
  if (input.length < 22 || input.length > maxBytes) throw new Error("Tamanho de projeto inválido.");
  // Uma cópia explícita também isola Buffer do Node, cujo slice compartilha memória.
  const bytes = new Uint8Array(input);
  const seen = new Set<string>();
  let total = 0;

  // Ler somente o manifesto até saber qual contrato aplicar aos demais arquivos.
  const { "manifest.json": header } = unzipSync(bytes, {
    filter(entry) {
      total += entry.originalSize;
      if (seen.size >= 64 || seen.has(entry.name) || total > maxBytes) {
        throw new Error("Estrutura ZIP inválida.");
      }
      seen.add(entry.name);
      if (entry.name !== "manifest.json") return false;
      if (entry.compression !== 0 || entry.size !== entry.originalSize || entry.size > 16384) {
        throw new Error("Manifesto incompatível.");
      }
      return true;
    },
  });
  if (!header) throw new Error("Manifesto ausente.");
  const raw = decode(header);
  const { schemaVersion } = z.object({ schemaVersion: z.number().int().positive().safe() }).parse(raw);
  if (schemaVersion !== 1) {
    return { status: "unsupported", bytes,
      message: "Versão " + schemaVersion + " incompatível. Arquivo original preservado." };
  }

  const { files } = manifest.parse(raw);
  const allowed = new Set<string>(names);
  const entries = unzipSync(bytes, {
    filter(entry) {
      if (entry.name === "manifest.json") return false;
      if (!allowed.has(entry.name) || entry.compression !== 0 || entry.size !== entry.originalSize) {
        throw new Error("Entrada ZIP incompatível com o formato 1.");
      }
      return true;
    },
  });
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
