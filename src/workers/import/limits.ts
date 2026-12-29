import { directory, extract, path, ZipError, type ArchiveLimits } from "../../core/zip";
import { XmlError, decode, invalid, over, required, tree } from "./xml-nodes";
export type { ArchiveLimits } from "../../core/zip";

export type XmlFormat = "musicxml" | "mxl";
export type XmlDocument = { format: XmlFormat; document: Uint8Array; attachments?: number };

export const maxXmlBytes = 8 * 1024 * 1024;
const ceilings: ArchiveLimits = { maxBytes: maxXmlBytes, maxExpandedBytes: maxXmlBytes, maxEntries: 64 };
const manifestName = "META-INF/container.xml";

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
    if (error instanceof ZipError) {
      if (error.status===413) return over(error.message);
      return invalid(error.message);
    }
    return invalid("Arquivo MXL danificado.");
  }
}
