import type { Project } from "../../core/archive";
import type { Counts, XmlReport } from "./diff";
import type { XmlFormat } from "./limits";

export type ImportedXml = { project: Project; format: XmlFormat; version: string; report: XmlReport };

export function readXml(_bytes: Uint8Array, _reference?: Partial<Counts>): ImportedXml {
  throw new Error("Conversão MusicXML ainda não implementada.");
}
