import { deflateSync } from "fflate";
import { crc32, extract } from "../core/zip";
import { parseProject } from "../core/archive";
import { identifier } from "../core/model";

const limit = 16 * 1024 * 1024;
const encodedLimit = 5 * 1024 * 1024;
const encoding = "deflate-base64-v1";
const decoder = new TextDecoder("utf-8", { fatal: true });

export type Listing = { id: string; title: string; updated: number };
type Packed = Listing & { format: typeof encoding; data: string; bytes: number; checksum: number };
type Entry = Packed | (Listing & { format: "json"; project: unknown });

function base64(data: Uint8Array) {
  if ("toBase64" in data && typeof data.toBase64 === "function") return data.toBase64() as string;
  const chunks: string[] = [];
  // Blocos múltiplos de três evitam preenchimento Base64 no meio dos dados.
  for (let i = 0; i < data.length; i += 24576) {
    chunks.push(btoa(String.fromCharCode(...data.subarray(i, i + 24576))));
  }
  return chunks.join("");
}

export function compact(text: string, info: Listing) {
  if (text.length > limit) throw new Error("A revisão local ultrapassa 16 MiB.");
  const bytes = new TextEncoder().encode(text);
  if (bytes.length > limit) throw new Error("A revisão local ultrapassa 16 MiB.");
  const compressed = deflateSync(bytes, { level: 1 });
  if (compressed.length > encodedLimit * 3 / 4) throw new Error("A obra não cabe no armazenamento local.");
  const saved: Packed = {
    ...info, format: encoding, data: base64(compressed), bytes: bytes.length, checksum: crc32(bytes),
  };
  return JSON.stringify(saved);
}

/** A biblioteca só precisa dos metadados. A abertura confere a obra inteira. */
export function entry(id: string, text: string | null): Entry {
  if (!text || text.length > limit) throw new Error("Partitura indisponível neste navegador.");
  const raw = JSON.parse(text);
  const meta = raw?.format === undefined ? raw?.project?.score : raw;
  if (!identifier.safeParse(id).success || meta?.id !== id || typeof meta.title !== "string" ||
      meta.title.length > 1024) {
    throw new Error("Vínculo de obra local inválido.");
  }
  if (raw.format === undefined) {
    return { id, title: meta.title, updated: Number.isSafeInteger(raw.updated) ? raw.updated : 0,
      format: "json", project: raw.project };
  }
  if (raw.format !== encoding || !Number.isSafeInteger(raw.updated) ||
      !Number.isInteger(raw.bytes) || raw.bytes < 1 || raw.bytes > limit ||
      !Number.isInteger(raw.checksum) || raw.checksum < 0 || raw.checksum > 0xffffffff ||
      typeof raw.data !== "string" || !raw.data.length || raw.data.length % 4 || raw.data.length > encodedLimit) {
    throw new Error("Formato ou tamanho local inválido.");
  }
  return raw as Packed;
}

export function restore(record: Entry) {
  if (record.format === "json") return parseProject(record.project);
  const binary = atob(record.data);
  const data = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) data[i] = binary.charCodeAt(i);
  // O mesmo leitor dos projetos limita a expansão em blocos e confere o CRC.
  const bytes = extract({ method: 8, size: record.bytes, crc: record.checksum, data });
  const value = JSON.parse(decoder.decode(bytes));
  const p = parseProject(value.project);
  if (p.score.id !== record.id || p.score.title !== record.title || value.updated !== record.updated)
    throw new Error("Metadados locais incompatíveis com a obra.");
  return p;
}
