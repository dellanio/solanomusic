import type { Project } from "../../core/archive";
import { midiBytes } from "../../core/play/midi";
import { partView } from "../../layout/part";
import { renderMp3 } from "../../workers/audio/encode";
import { artifact, freezeExport, renderArtifact, soundNotes, type OutputOptions } from "../../workers/export/artifact";
import type { ExportRequest } from "./contracts";

function selectedScore(project: Project, ids: string[]) {
  const result = partView(project, ids[0]!);
  const parts = ids.map(id => project.score.parts.find(part => part.id === id)!);
  result.score.parts = parts;
  result.instruments = project.instruments.filter(p => parts.some(part => part.instrumentId === p.id));
  return result;
}

export async function dispatch(project: Project, request: ExportRequest) {
  const { revisionId, operationId, format, parts } = request;
  const options: OutputOptions = { ...request.options, format };
  if (parts.length === 1) options.partId = parts[0]!;
  if (request.options.view && format !== "solano") project.layouts.view = request.options.view;

  if (parts.length > 1) {
    options.allParts = true;
    if (format === "midi" || format === "mp3") {
      // Preservar a grade para não perder mudanças de andamento e sinais das partes omitidas.
      const playback = { ...request.options, parts };
      const frozen = { project, options, revision: revisionId, requestId: operationId };
      if (format === "midi") return artifact(frozen, midiBytes(project, playback), soundNotes(project, playback));
      if (!options.allowSubstitutes) throw new Error("Síntese aproximada não autorizada.");
      return artifact(frozen, renderMp3(project, playback), soundNotes(project, playback, true));
    }
    if (format === "musicxml" || format === "mxl") project = selectedScore(project, parts);
  }
  return renderArtifact(freezeExport(project, options, revisionId, operationId));
}
