import { zipSync } from "fflate";
import type { Project } from "../../core/archive";
import { midiFiles } from "../../core/play/midi";
import type { PlaybackOptions } from "../../core/play/mix";

/** Os caminhos internos nunca contêm títulos ou identificadores da conta.
 * Número, ordem, revisão e data estáveis mantêm os bytes na repetição do pedido. */
export function midiOutput(p: Project, options: PlaybackOptions, revision: number, allowGroups = false) {
  const { files, warning } = midiFiles(p, options, allowGroups === true);
  if (files.length === 1) return { bytes: files[0]!, mime: "audio/midi", warnings: [] };
  const total = String(files.length).padStart(2, "0");
  const entries = files.map((bytes, i) => {
    const number = String(i + 1).padStart(total.length, "0");
    return [number + " de " + total + " - r" + revision + ".mid", bytes] as const;
  });
  const bytes = zipSync(Object.fromEntries(entries), { mtime: new Date(2000, 0, 1), level: 6 });
  return { bytes, mime: "application/zip", warnings: [warning] };
}
