import type { Project } from "../../core/archive";
import { resolveMix, type Mix, type MixPart, type PlaybackOptions } from "../../core/play/mix";
import { playbackRoute, staffMeasures } from "../../core/play/route";

export function muteReason(strip: Mix[string] | undefined, solo: boolean) {
  if (strip?.mute) return "silenciada";
  if (strip?.volume === 0) return "volume em zero";
  if (solo && !strip?.solo) return "fora do solo";
  return "";
}

/** O primeiro ataque de uma parte pode estar na pauta inferior ou fora de A–B. */
export function partsWithNotes(p: Project, bars: readonly { index: number }[]) {
  const indices = [...new Set(bars.map(bar => bar.index))];
  const active = new Set<string>();
  for (const part of p.score.parts) {
    if (staffMeasures(part).some(staff => indices.some(index =>
      staff[index]!.voices.some(voice => voice.events.some(event => event.kind === "note")),
    ))) active.add(part.id);
  }
  return active;
}

// As verificações de abertura e de fila só precisam expandir a rota se algum
// perfil estiver sem som. O diagnóstico da tela já dispõe da ordem executada.
export function missingTrack(p: Project, options: PlaybackOptions, tracks: MixPart[]) {
  const profiles = new Set(p.instruments.filter(item => item.sound === "none").map(item => item.id));
  const missing = tracks.filter(track => profiles.has(track.instrument));
  if (!missing.length) return;
  const route = playbackRoute(p, options.startMeasure ?? 0, !!options.linear, options.endMeasure);
  const active = partsWithNotes(p, route);
  return missing.find(track => active.has(track.partId));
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
  const active = partsWithNotes(p, bars);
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
    if (!active.has(part.id)) {
      omitted.push(original.name + " · só pausas neste trecho");
      continue;
    }
    const chosen = profiles.get(track.instrument)!;
    if (chosen.sound === "none") {
      issues.push(original.name + " está sem timbre. Em Mixagem, escolha um substituto ou silencie a faixa e exporte a mistura atual.");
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
