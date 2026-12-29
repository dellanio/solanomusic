import { Inflate } from "fflate";

export type ArchiveLimits = { maxBytes: number; maxEntries: number; maxExpandedBytes: number };

export class ZipError extends Error {
  constructor(readonly status:413|422,message:string) {super(message);}
}
function invalid(message="Estrutura ZIP inválida."):never {throw new ZipError(422,message);}
function over(message:string):never {throw new ZipError(413,message);}
const decoder = new TextDecoder("utf-8", { fatal:true });
function decode(bytes:Uint8Array) {
  try { return decoder.decode(bytes); }
  catch { return invalid("Nome de arquivo inválido no ZIP."); }
}

type Member = { method: number; size: number; crc: number; data: Uint8Array };

export function path(name: string) {
  const parts = name.split("/");
  if (parts.at(-1) === "") parts.pop(); // Diretório explícito.
  if (!parts.length || parts.some(part => !part || part === "." || part === "..") ||
      /[\\:\x00-\x1f\x7f]|%(?:2e|2f|5c)/i.test(name)) {
    invalid("Caminho inválido no arquivo ZIP.");
  }
  return name;
}

// Ler o diretório antes de descompactar. Rejeitar ZIP64, criptografia,
// volumes, sobreposições e divergências entre cabeçalhos locais e centrais.
export function directory(bytes: Uint8Array, limits: ArchiveLimits) {
  if (bytes.length>limits.maxBytes) over("O arquivo ultrapassa a cota.");
  if (bytes.length<22) invalid("ZIP incompleto.");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (at: number) => view.getUint16(at, true);
  const u32 = (at: number) => view.getUint32(at, true);
  let end = bytes.length - 22;
  const floor = Math.max(0, end - 65535);
  while (end >= floor && (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== bytes.length)) end--;
  if (end < floor || u32(end + 4) !== 0 || u16(end + 8) !== u16(end + 10)) invalid("ZIP incompleto.");
  const count = u16(end + 10);
  if (count > limits.maxEntries) over("Entradas demais no ZIP.");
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
    if (entries.has(name)) invalid("Entrada ZIP repetida.");
    if (name === "META-INF/container.xml" && size > 65536) over("Manifesto ZIP muito grande.");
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

// Cada tabela avança o mesmo CRC-32 do ZIP por mais um byte. O laço
// principal lê quatro de uma vez, mesmo em uma subarray não alinhada.
function nextCrcTable(previous: Uint32Array) {
  return Uint32Array.from(previous, value => (value >>> 8) ^ crcTable[value & 255]!);
}
const crc2 = nextCrcTable(crcTable);
const crc3 = nextCrcTable(crc2);
const crc4 = nextCrcTable(crc3);

export function crc32(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let crc = 0xffffffff;
  let i = 0;
  for (; i + 3 < bytes.length; i += 4) {
    const word = crc ^ view.getUint32(i, true);
    crc = crc4[word & 255]! ^ crc3[(word >>> 8) & 255]! ^
      crc2[(word >>> 16) & 255]! ^ crcTable[word >>> 24]!;
  }
  for (; i < bytes.length; i++) crc = (crc >>> 8) ^ crcTable[(crc ^ bytes[i]!) & 255]!;
  return (crc ^ 0xffffffff) >>> 0;
}

export function extract(member: Member | undefined) {
  if (!member) invalid("Manifesto ou partitura ausente no ZIP.");
  const { data, size, method } = member;
  let result = data;
  if (method === 8) {
    // Fluxo em blocos pequenos. Um tamanho falso não pode ampliar o destino.
    result = new Uint8Array(size);
    let written = 0;
    const stream = new Inflate(chunk => {
      if (written + chunk.length > size) over("Expansão do ZIP maior que a declarada.");
      result.set(chunk, written);
      written += chunk.length;
    });
    for (let i = 0; i < data.length; i += 1024) {
      stream.push(data.subarray(i, i + 1024), i + 1024 >= data.length);
    }
    if (!data.length || written !== size) invalid("Entrada ZIP truncada.");
  }
  if (crc32(result) !== member.crc) invalid("Falha de integridade no ZIP.");
  return result;
}
