export type ArchiveLimits = { maxBytes: number; maxEntries: number; maxExpandedBytes: number };
export type XmlFormat = "musicxml" | "mxl";
export type XmlDocument = { format: XmlFormat; document: Uint8Array };

export function inspectArchive(_input: Uint8Array, _limits?: Partial<ArchiveLimits>): XmlDocument {
  throw new Error("Leitura de arquivos MusicXML ainda não implementada.");
}
