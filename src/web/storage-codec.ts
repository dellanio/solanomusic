import { deflateSync } from "fflate";
import { crc32, extract } from "../core/zip";
import { parseProject } from "../core/archive";
import { identifier } from "../core/model";
import { z } from "zod";
import { cardSchema } from "../core/library";

const limit = 16 * 1024 * 1024;
const encodedLimit = 5 * 1024 * 1024;
const encoding = "deflate-base64-v1";
const withIds = "deflate-ids-base64-v2";
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

export type Listing = { id: string; title: string; updated: number };
const preview = z.object({ revision: z.number().int().nonnegative().safe(), card: cardSchema }).strict();
type Header = Listing & { preview?: z.infer<typeof preview> };
type Payload = Header & { data: string; bytes: number; checksum: number };
type Packed = Payload & ({ format: typeof encoding } | { format: typeof withIds; ids: string; idsChecksum: number });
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

function unbase64(text: string) {
  if ("fromBase64" in Uint8Array && typeof Uint8Array.fromBase64 === "function")
    return Uint8Array.fromBase64(text) as Uint8Array;
  const binary = atob(text);
  const data = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) data[i] = binary.charCodeAt(i);
  return data;
}

// A chave "id" seguida de UUID minúsculo ocupa 43 bytes no JSON. Esses
// identificadores quase nunca se repetem. Guardar seus 16 bytes em ordem
// deixa para o DEFLATE só o texto musical e a estrutura repetida da grade.
const field = encoder.encode('"id":"');
const hex = encoder.encode("0123456789abcdef");
const digit = new Uint8Array(256).fill(255);
hex.forEach((code, i) => { digit[code] = i; });
const span = field.length + 36 + 1;
const marker = 255; // U+00FF é C3 BF. Um byte FF isolado nunca ocorre em UTF-8.

function takeId(bytes: Uint8Array, at: number, ids: Uint8Array, start: number) {
  if (bytes[at + span - 1] !== 34) return false;
  for (let j = 0; j < field.length; j++) if (bytes[at++] !== field[j]) return false;
  for (let i = 0; i < 16; i++) {
    if ((i === 4 || i === 6 || i === 8 || i === 10) && bytes[at++] !== 45) return false;
    const upper = digit[bytes[at++]!]!;
    const lower = digit[bytes[at++]!]!;
    if ((upper | lower) > 15) return false;
    ids[start + i] = (upper << 4) | lower;
  }
  return true;
}

function separate(bytes: Uint8Array) {
  const ids = new Uint8Array(Math.floor(bytes.length / span) * 16);
  let used = 0;
  let source = 0;
  let end = 0;
  // O primeiro hífen fica oito algarismos depois do início do UUID.
  // Copia os intervalos entre os IDs sem ler o texto musical byte a byte.
  for (let dash = bytes.indexOf(45); dash >= 0;) {
    const begin = dash - field.length - 8;
    if (begin < source || !takeId(bytes, begin, ids, used)) {
      // Outra chave válida só pode começar depois deste hífen.
      const quote = bytes.indexOf(34, dash + 1);
      if (quote < 0) break;
      dash = bytes.indexOf(45, quote + field.length + 8);
      continue;
    }
    bytes.copyWithin(end, source, begin);
    end += begin - source;
    bytes[end++] = marker;
    used += 16;
    source = begin + span;
    dash = bytes.indexOf(45, source);
  }
  bytes.copyWithin(end, source);
  end += bytes.length - source;
  return { body: bytes.subarray(0, end), ids: ids.subarray(0, used) };
}

function invalidIds(): never {
  throw new Error("Identificadores da revisão local incompletos ou alterados.");
}

function reunite(body: Uint8Array, ids: Uint8Array, size: number) {
  const result = new Uint8Array(size);
  let at = 0;
  let used = 0;
  for (let i = 0; i < body.length; i++) {
    if (body[i] !== marker) {
      result[at++] = body[i]!;
      continue;
    }
    if (used + 16 > ids.length || at + span > size) invalidIds();
    result.set(field, at);
    at += field.length;
    for (let j = 0; j < 16; j++) {
      if (j === 4 || j === 6 || j === 8 || j === 10) result[at++] = 45;
      const value = ids[used++]!;
      result[at++] = hex[value >>> 4]!;
      result[at++] = hex[value & 15]!;
    }
    result[at++] = 34;
  }
  if (used !== ids.length || at !== size) invalidIds();
  return result;
}

export function compact(text: string, info: Header, split = true): string {
  if (text.length > limit) throw new Error("A revisão local ultrapassa 16 MiB.");
  const bytes = encoder.encode(text);
  if (bytes.length > limit) throw new Error("A revisão local ultrapassa 16 MiB.");
  const { body, ids } = split ? separate(bytes) : { body: bytes, ids: new Uint8Array(0) };
  const compressed = deflateSync(body, { level: 1 });
  if (4 * (Math.ceil(compressed.length / 3) + Math.ceil(ids.length / 3)) > encodedLimit) {
    if (ids.length) return compact(text, info, false);
    throw new Error("A obra não cabe no armazenamento local.");
  }
  const payload = { ...info, data: base64(compressed), bytes: bytes.length, checksum: crc32(body) };
  const saved: Packed = ids.length
    ? { ...payload, format: withIds, ids: base64(ids), idsChecksum: crc32(ids) }
    : { ...payload, format: encoding };
  return JSON.stringify(saved);
}

function checksum(value: number) {
  return Number.isInteger(value) && value >= 0 && value <= 0xffffffff;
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
  if ((raw.format !== encoding && raw.format !== withIds) || !Number.isSafeInteger(raw.updated) ||
      !Number.isInteger(raw.bytes) || raw.bytes < 1 || raw.bytes > limit ||
      !checksum(raw.checksum) ||
      typeof raw.data !== "string" || !raw.data.length || raw.data.length % 4 || raw.data.length > encodedLimit) {
    throw new Error("Formato ou tamanho local inválido.");
  }
  if (raw.format === withIds) {
    if (typeof raw.ids !== "string" || !raw.ids.length || raw.ids.length % 4 ||
        raw.data.length + raw.ids.length > encodedLimit || !checksum(raw.idsChecksum)) invalidIds();
  } else if (raw.ids !== undefined || raw.idsChecksum !== undefined) invalidIds();
  // A ficha é uma projeção opcional. Uma ficha inválida nunca impede a
  // abertura e a validação das partituras gravadas nas duas versões.
  if (raw.preview !== undefined) {
    const parsed = preview.safeParse(raw.preview);
    if (parsed.success) raw.preview = parsed.data;
    else delete raw.preview;
  }
  return raw as Packed;
}

export function restore(record: Entry) {
  if (record.format === "json") return parseProject(record.project);
  let size = record.bytes;
  let ids: Uint8Array | undefined;
  if (record.format === withIds) {
    ids = unbase64(record.ids);
    const count = ids.length / 16;
    if (!Number.isInteger(count) || !count || count * span > size || crc32(ids) !== record.idsChecksum)
      invalidIds();
    size -= count * (span - 1);
  }
  // O limite de expansão cobre o JSON completo, inclusive os IDs restaurados.
  const body = extract({ method: 8, size, crc: record.checksum, data: unbase64(record.data) });
  const bytes = ids ? reunite(body, ids, record.bytes) : body;
  const value = JSON.parse(decoder.decode(bytes));
  const p = parseProject(value.project);
  if (p.score.id !== record.id || p.score.title !== record.title || value.updated !== record.updated)
    throw new Error("Metadados locais incompatíveis com a obra.");
  return p;
}
