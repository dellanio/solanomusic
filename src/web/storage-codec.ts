import { deflateSync, inflateSync } from "fflate";
import { parseProject } from "../core/archive";
import { identifier } from "../core/model";

const limit = 16 * 1024 * 1024;
const encodedLimit = 5 * 1024 * 1024;
const encoding = "deflate-base64-v1";
const decoder = new TextDecoder("utf-8", { fatal: true });

export type Listing = { id: string; title: string; updated: number };
type Packed = Listing & { format: typeof encoding; data: string; bytes: number; checksum: number };
type Entry = Packed | (Listing & { format: "json"; project: unknown });

// Adler-32 detecta corrupção acidental do JSON. Não é uma assinatura.
function checksum(bytes: Uint8Array) {
  let a = 1;
  let b = 0;
  for (let i = 0; i < bytes.length;) {
    const end = Math.min(bytes.length, i + 5552);
    while (i < end) {
      a += bytes[i++]!;
      b += a;
    }
    a %= 65521;
    b %= 65521;
  }
  return b * 65536 + a;
}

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
    ...info, format: encoding, data: base64(compressed), bytes: bytes.length, checksum: checksum(bytes),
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
  // Um byte sentinela distingue uma expansão excessiva de uma saída exata.
  const bytes = inflateSync(data, { out: new Uint8Array(record.bytes + 1) });
  if (bytes.length !== record.bytes || checksum(bytes) !== record.checksum)
    throw new Error("Falha de integridade na revisão local.");
  const value = JSON.parse(decoder.decode(bytes));
  const p = parseProject(value.project);
  if (p.score.id !== record.id || p.score.title !== record.title || value.updated !== record.updated)
    throw new Error("Metadados locais incompatíveis com a obra.");
  return p;
}
