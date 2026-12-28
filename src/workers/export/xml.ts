import type { Project } from "../../core/archive";
import type { XmlFormat } from "../import/limits";

export type ExportedXml = { bytes: Uint8Array; warnings: string[] };

export function writeXml(_project: Project, _target?: XmlFormat): ExportedXml {
  throw new Error("Saída MusicXML ainda não implementada.");
}

export function writeXmlBlocks(_projects: Project[], _target?: XmlFormat): Array<ExportedXml & { name: string }> {
  throw new Error("Saída MusicXML em blocos ainda não implementada.");
}
