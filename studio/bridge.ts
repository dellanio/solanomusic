import { readMidi } from "../src/workers/import/midi";
import { writeProject, readProject } from "../src/core/archive";
export async function convert(data: Uint8Array, name: string) {
  const { project, report } = readMidi(data, 16);
  project.score.title = name.trim().slice(0, 70) || "Transcrição";
  const bytes = await writeProject(project);
  const check = await readProject(bytes);
  if (check.status !== "ok") throw Error("Falha ao reabrir projeto.");
  return { bytes, report };
}
