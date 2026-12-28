import type { Project } from "../../core/archive";
import { resolveMix, type Mix, type PlaybackOptions } from "../../core/play/mix";
import { staffMeasures } from "../../core/play/route";

export function muteReason(strip: Mix[string] | undefined, solo: boolean) {
  if (strip?.mute) return "silenciada";
  if (strip?.volume === 0) return "volume em zero";
  if (solo && !strip?.solo) return "fora do solo";
  return "";
}

// Compartilhar a decisão entre a prévia e o recibo. Usar a rota efetiva,
// inclusive nas pautas adicionais, sem construir o sinal PCM na interface.
export function audioTracks(
  p: Project, options: PlaybackOptions, bars: readonly { index: number }[],
  tracks = resolveMix(p, options.mix, options.scope, options.parts),
) {
  const selected = new Set(options.parts);
  const solo = options.scope === "current" && !!options.mix &&
    p.score.parts.some(part => Object.hasOwn(options.mix!, part.id) && options.mix![part.id]?.solo);
  const byId = new Map(tracks.map(track => [track.partId, track]));
  const profiles = new Map(p.instruments.map(profile => [profile.id, profile]));
  const indices = [...new Set(bars.map(bar => bar.index))];
  const issues: string[] = [];
  const changes: string[] = [];
  const omitted: string[] = [];
  const heard: { partId: string; name: string }[] = [];
  for (const part of p.score.parts) {
    if (selected.size && !selected.has(part.id)) continue;
    const original = profiles.get(part.instrumentId)!;
    const track = byId.get(part.id);
    if (!track) {
      const strip = options.mix && Object.hasOwn(options.mix, part.id) ? options.mix[part.id] : undefined;
      omitted.push(original.name + " · " + (muteReason(strip, solo) || "fora da mistura"));
      continue;
    }
    const chosen = profiles.get(track.instrument)!;
    if (chosen.sound === "none") {
      issues.push(original.name + " está sem timbre. Em Mixagem, escolha um substituto ou silencie a faixa e exporte a mistura atual.");
      continue;
    }
    const sound = staffMeasures(part).some(staff => indices.some(index =>
      staff[index]!.voices.some(voice => voice.events.some(event => event.kind === "note")),
    ));
    if (!sound) {
      omitted.push(original.name + " · só pausas neste trecho");
      continue;
    }
    if (chosen.id !== original.id) changes.push(original.name + " → " + chosen.name);
    // A lista identifica os músicos da grade. O perfil substituto pode
    // ser compartilhado por várias partes e aparece no aviso de timbre.
    heard.push({partId: part.id, name: original.name});
  }
  const warnings: string[] = [];
  if (changes.length) warnings.push("Substituições de timbre. " + changes.join(", ") + ".");
  if (omitted.length) warnings.push("Sem som nesta mistura. " + omitted.join(", ") + ".");
  return { heard, warnings, issues };
}
