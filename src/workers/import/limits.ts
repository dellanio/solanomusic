import { Inflate } from "fflate";
import { XmlError, decode, invalid, over, required, tree } from "./xml-nodes";

export type ArchiveLimits = { maxBytes: number; maxEntries: number; maxExpandedBytes: number };
export type XmlFormat = "musicxml" | "mxl";
export type XmlDocument = { format: XmlFormat; document: Uint8Array; attachments?: number };

export const maxXmlBytes = 8 * 1024 * 1024;
const ceilings: ArchiveLimits = { maxBytes: maxXmlBytes, maxExpandedBytes: maxXmlBytes, maxEntries: 64 };
const manifestName = "META-INF/container.xml";
type Member = { method: number; size: number; crc: number; data: Uint8Array };

function path(name: string) {
  const parts = name.split("/");
  if (parts.at(-1) === "") parts.pop(); // Diretório explícito.
  if (!parts.length || parts.some(part => !part || part === "." || part === "..") ||
      /[\\:\x00-\x1f\x7f]|%(?:2e|2f|5c)/i.test(name)) {
    invalid("Caminho inválido no arquivo MXL.");
  }
  return name;
}

// Ler o diretório antes de descompactar. Rejeitar ZIP64, criptografia,
// volumes, sobreposições e divergências entre cabeçalhos locais e centrais.
function directory(bytes: Uint8Array, limits: ArchiveLimits) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (at: number) => view.getUint16(at, true);
  const u32 = (at: number) => view.getUint32(at, true);
  let end = bytes.length - 22;
  const floor = Math.max(0, end - 65535);
  while (end >= floor && (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== bytes.length)) end--;
  if (end < floor || u32(end + 4) !== 0 || u16(end + 8) !== u16(end + 10)) invalid("ZIP incompleto.");
  const count = u16(end + 10);
  if (count > limits.maxEntries) over("Entradas demais no MXL.");
  const first = u32(end + 16);
  if (first + u32(end + 12) !== end) invalid("Diretório ZIP inválido.");
  let at = first;
  let total = 0;
  const entries = new Map<string, Member>();
  const spans: [number, number][] = [];

  for (let i = 0; i < count; i++) {
    if (at + 46 > end || u32(at) !== 0x02014b50 || u16(at + 34)) invalid("Entrada ZIP inválida.");
    const flags = u16(at + 8);
    const method = u16(at + 10);
    const crc = u32(at + 16);
    const compressed = u32(at + 20);
    const size = u32(at + 24);
    total += size;
    if (total > limits.maxExpandedBytes) over("O conteúdo descompactado ultrapassa a cota.");
    if ((flags & ~0x080e) || (method !== 0 && method !== 8) || (method === 0 && size !== compressed) ||
        (u16(at + 40) & 0xf000) === 0xa000) invalid("Entrada ZIP incompatível.");
    const length = u16(at + 28);
    const next = at + 46 + length + u16(at + 30) + u16(at + 32);
    if (!length || length > 512 || next > end) invalid();
    const name = path(decode(bytes.subarray(at + 46, at + 46 + length)));
    if (entries.has(name)) invalid("Entrada MXL repetida.");
    if (name === manifestName && size > 65536) over("Manifesto MXL muito grande.");
    const local = u32(at + 42);
    if (local + 30 > first || u32(local) !== 0x04034b50 || u16(local + 6) !== flags ||
        u16(local + 8) !== method || u16(local + 26) !== length ||
        decode(bytes.subarray(local + 30, local + 30 + length)) !== name) invalid("Cabeçalho ZIP divergente.");
    const start = local + 30 + length + u16(local + 28);
    let finish = start + compressed;
    if (finish > first) invalid();
    let metadata = local + 14;
    if (flags & 8) {
      metadata = finish + (u32(finish) === 0x08074b50 ? 4 : 0);
      finish = metadata + 12;
    }
    if (finish > first || u32(metadata) !== crc || u32(metadata + 4) !== compressed ||
        u32(metadata + 8) !== size) invalid("Tamanho ou CRC divergente no ZIP.");
    spans.push([local, finish]);
    entries.set(name, { method, size, crc, data: bytes.subarray(start, start + compressed) });
    at = next;
  }
  spans.sort((a, b) => a[0] - b[0]);
  if (at !== end || spans.some(([start], i) => start < (spans[i - 1]?.[1] ?? 0))) invalid();
  return entries;
}

const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let bit = 0; bit < 8; bit++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
  return n;
});

function extract(member: Member | undefined) {
  if (!member) invalid("Manifesto ou partitura ausente no MXL.");
  const { data, size, method } = member;
  let result = data;
  if (method === 8) {
    // Fluxo em blocos pequenos. Um tamanho falso não pode ampliar o destino.
    result = new Uint8Array(size);
    let written = 0;
    const stream = new Inflate(chunk => {
      if (written + chunk.length > size) over("Expansão do MXL maior que a declarada.");
      result.set(chunk, written);
      written += chunk.length;
    });
    for (let i = 0; i < data.length; i += 1024) {
      stream.push(data.subarray(i, i + 1024), i + 1024 >= data.length);
    }
    if (!data.length || written !== size) invalid("Entrada MXL truncada.");
  }
  let crc = 0xffffffff;
  for (const byte of result) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255]!;
  if (((crc ^ 0xffffffff) >>> 0) !== member.crc) invalid("Falha de integridade no MXL.");
  return result;
}

export function inspectArchive(input: Uint8Array, requested: Partial<ArchiveLimits> = {}): XmlDocument {
  const limits = { ...ceilings };
  for (const key of Object.keys(ceilings) as (keyof ArchiveLimits)[]) {
    const value = requested[key] ?? ceilings[key];
    if (!Number.isSafeInteger(value) || value < 0) invalid("Limite de leitura inválido.");
    limits[key] = Math.min(value, ceilings[key]);
  }
  if (!input.length) invalid("Arquivo vazio.");
  if (input.length > limits.maxBytes) over();
  const bytes = new Uint8Array(input);
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    if (bytes.length > limits.maxExpandedBytes) over();
    return { format: "musicxml", document: bytes };
  }
  try {
    const entries = directory(bytes, limits);
    const mime = entries.get("mimetype");
    const expected = "application/vnd.recordare.musicxml";
    if (mime && (mime.size !== expected.length || decode(extract(mime)) !== expected)) {
      invalid("O tipo de mídia declarado não corresponde a um MXL.");
    }
    const container = tree(extract(entries.get(manifestName)));
    if (container.name !== "container" || container.children.length !== 1) invalid("Manifesto MXL inválido.");
    const roots = required(container, "rootfiles");
    const first = roots.children[0];
    if (!first || roots.children.some(item => item.name !== "rootfile") ||
        !first.attrs["full-path"] || (first.attrs["media-type"] &&
        first.attrs["media-type"] !== "application/vnd.recordare.musicxml+xml")) {
      invalid("O manifesto não identifica uma partitura MusicXML.");
    }
    const name = path(first.attrs["full-path"]);
    if (name === manifestName || name === "mimetype" || name.endsWith("/")) invalid("Raiz inválida no MXL.");
    // As representações alternativas podem ser PDFs, imagens ou áudio.
    // Não abrir esses anexos nem encaminhá-los a outro leitor.
    const attachments = [...entries.keys()].filter(file =>
      !file.endsWith("/") && file !== manifestName && file !== "mimetype" && file !== name).length;
    return { format: "mxl", document: extract(entries.get(name)), attachments };
  } catch (error) {
    if (error instanceof XmlError) throw error;
    return invalid("Arquivo MXL danificado.");
  }
}
