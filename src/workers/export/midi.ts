import { zipSync } from "fflate";
import { artifact, type Frozen } from "./frozen";
import { midiFiles } from "../../core/play/midi";
import type { PlaybackOptions } from "../../core/play/mix";

/** Os caminhos internos nunca contêm títulos ou identificadores da conta.
 * Número, ordem, revisão e data estáveis mantêm os bytes na repetição do pedido. */
export function midiArtifact(frozen: Frozen, options: PlaybackOptions, warnings: string[] = []) {
  const { project, revision } = frozen;
  const { files, warning } = midiFiles(project, options, frozen.options.midiGroups === true);
  if (files.length === 1) return artifact(frozen, files[0]!, warnings);
  const total = String(files.length).padStart(2, "0");
  const entries = files.map((bytes, i) => {
    const number = String(i + 1).padStart(total.length, "0");
    return [number + " de " + total + " - r" + revision + ".mid", bytes] as const;
  });
  const bytes = zipSync(Object.fromEntries(entries), { mtime: new Date(2000, 0, 1), level: 6 });
  return artifact(frozen, bytes, [warning, ...warnings], true);
}
