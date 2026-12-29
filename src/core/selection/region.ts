import { checkPositions } from "../indications";
import { parseProject, type Project } from "../archive";
import { partFor, staffs, type Measure, type Staff, type Voice } from "../model";
import { measureLabel } from "../measures";
import { unpitched } from "../pitch";
import { invalidTies } from "../ties";
import { compare, subtract, type Fraction } from "../time";
import {
  distance, length, linked, previous, readWindow, rest, segments, unlink, zero, type Entry, type Window,
} from "./interval";
import { duplicate, guardJumps, layers, overlay, type Changes } from "./layers";
import { writeSigns, writeTimeline } from "./paste";

export type Place = { index: number; at: Fraction };
export type RegionSelection = {
  staffId: string; staffCount?: number;
  voice: number; voiceCount?: number;
  from: Place; to: Place;
};
export type Layer = "notes" | "text" | "chords" | "articulations" | "dynamics";
export type RegionAction = (
  | { kind: "copy"; target: Place & { staffId: string; voice: number };
      pitch?: "sound" | "written"; layers?: Layer[]; detachGroups?: boolean }
  | { kind: "accent" }
  | { kind: "erase" }
  | { kind: "remove"; through: number }
) & { repairLinks?: boolean };

export type RegionPreview = {
  project: Project; voiceId: string; start: Fraction; ids: string[];
  summary: string; duration: Fraction; affected: number; replaced: number;
  warnings: string[]; requiresConfirmation: boolean;
  sounds: { from: number; to: number; written: number }[];
};

function profile(p: Project, staff: Staff) {
  const key = partFor(p.score, staff.id).instrumentId;
  const result = p.instruments.find(i => i.id === key);
  if (!result) throw new Error("O instrumento da pauta está ausente.");
  return result;
}

function checkLinks(stats: Changes, action: RegionAction) {
  if (!action.repairLinks) {
    throw new Error("A seleção corta uma ligadura. Inclua as duas pontas ou autorize o reparo das ligações.");
  }
  stats.confirm = true;
  stats.warnings.add("Ligadura na borda do recorte. As pontas sem par serão retiradas só da região alterada e da nota ligada a ela.");
}

function overwritten(window: Window, stats: Changes) {
  guardJumps(window.entries);
  for (const { event } of window.entries) {
    if (event.kind === "note") stats.replaced++;
    if (event.kind === "note" || event.marks?.length || event.text || event.tuplet || event.beam) stats.confirm = true;
  }
}

function erase(duration: Fraction): Entry {
  return { event: rest(duration), offset: zero, languages: undefined };
}

function description(bars: readonly Measure[], area: RegionSelection, action: RegionAction, first: number, dest: number) {
  const labels = { copy: "Cópia", accent: "Acento", erase: "Apagar com pausas", remove: "Remover tempo" };
  const point = (p: Place) => "c. " + measureLabel(bars, p.index) + " em " + p.at.join("/");
  const range = (index: number, count = 1) => count === 1 ? String(index + 1) : (index + 1) + " a " + (index + count);
  const lanes = (n: number, voice: number) => "pauta " + range(n, area.staffCount) + " · voz " + range(voice, area.voiceCount);
  const source = labels[action.kind] + " · " + point(area.from) + " até " + point(area.to) + " · " + lanes(first, area.voice);
  if (action.kind === "copy") return source + " → " + point(action.target) + " · " + lanes(dest, action.target.voice);
  if (action.kind === "remove") return source + ". Deslocar até o fim do c. " + measureLabel(bars, action.through) + " e completar com pausas.";
  return source;
}

/** A origem é sempre o projeto recebido, inclusive quando os retângulos se
 * sobrepõem. O editor efetiva a prévia em uma única revisão. */
export function previewRegion(p: Project, area: RegionSelection, action: RegionAction): RegionPreview {
  const all = staffs(p.score);
  const copy = action.kind === "copy" ? action : undefined;
  const target = copy?.target ?? { ...area.from, staffId: area.staffId, voice: area.voice };
  const first = all.findIndex(s => s.id === area.staffId);
  const dest = all.findIndex(s => s.id === target.staffId);
  const rows = area.staffCount ?? 1;
  const voices = area.voiceCount ?? 1;
  if (first < 0 || dest < 0 || !Number.isInteger(rows) || rows < 1 || Math.max(first, dest) + rows > all.length) {
    throw new Error("Escolha pautas consecutivas dentro da grade.");
  }
  if (![area.voice, target.voice, voices].every(Number.isSafeInteger) || voices < 1 || area.voice < 0 || target.voice < 0) {
    throw new Error("Escolha uma voz e uma quantidade de vozes válidas.");
  }
  const wanted = new Set(copy?.layers ?? layers);
  if (!wanted.size || [...wanted].some(l => !layers.includes(l))) throw new Error("Escolha uma camada no filtro da cópia.");
  const duration = distance(all[first]!, area.from, area.to);
  const signs = action.kind === "accent" || !wanted.has("notes");
  const sourceSpans = segments(all[first]!, area.from, duration);
  let reach = duration;
  if (action.kind === "remove") {
    const last = all[first]!.measures[action.through];
    if (!last || !Number.isInteger(action.through) || action.through < sourceSpans.at(-1)!.index) {
      throw new Error("O deslocamento deve incluir o fim da região e ficar dentro da obra.");
    }
    reach = distance(all[first]!, area.from, { index: action.through, at: length(last) });
  }
  const destSpans = segments(all[dest]!, target, reach);
  const stats: Changes = {
    warnings: new Set(), confirm: action.kind === "erase" || action.kind === "remove",
    replaced: 0, sounds: [], ids: new Set(),
  };
  const changed = new Map<Staff, Measure[]>();
  const focusPoint: { cursor?: { voiceId: string; start: Fraction } } = {};

  for (let row = 0; row < rows; row++) {
    const input = all[first + row]!;
    const output = all[dest + row]!;
    const from = profile(p, input), to = profile(p, output);
    const delta = copy?.pitch === "written" && !unpitched(from) ? from.writtenOffset - to.writtenOffset : 0;
    const bars = output.measures.slice();
    changed.set(output, bars);
    for (let v = 0; v < voices; v++) {
      const sourceVoice = area.voice + v;
      const destVoice = target.voice + v;
      const source = readWindow(input, sourceVoice, sourceSpans, signs ? "signs" : copy?.detachGroups ? "detach" : "whole");
      const destWindow = readWindow(output, destVoice, destSpans, signs ? "signs" : "whole");
      const begin = destWindow.slices[0]!;
      const save = (index: number, voice: Voice) => {
        const bar = bars[index]!;
        const updated = bar.voices.slice();
        updated[destVoice] = voice;
        bars[index] = { ...bar, voices: updated };
        if (!focusPoint.cursor) {
          const focus = voice.events.find(e => stats.ids.has(e.id));
          if (focus) focusPoint.cursor = { voiceId: voice.id, start: focus.start };
        }
      };

      if (signs) {
        if (action.kind === "accent") {
          for (const item of destWindow.entries) if (item.event.kind === "note") {
            item.event = { ...item.event, marks: [...new Set([...(item.event.marks ?? []), "accent"])] };
            stats.ids.add(item.event.id);
          }
        } else overlay(source.entries, destWindow.entries, [...wanted], stats, delta);
        writeSigns(destWindow, stats, save);
        continue;
      }

      if (source.detached) {
        stats.confirm = true;
        stats.warnings.add("O recorte de quiáltera manterá as durações exatas sem o agrupamento incompleto.");
      }
      const last = source.entries.at(-1)!;
      if (linked(last.event) || linked(previous(input, sourceVoice, source.slices[0]!)?.event)) {
        checkLinks(stats, action);
        if (linked(last.event)) last.event = unlink(last.event);
      }
      const prior = previous(output, destVoice, begin);
      if (prior && linked(prior.event)) {
        checkLinks(stats, action);
        if (prior.index === begin.index) begin.before[begin.before.length - 1] = unlink(prior.event);
        else {
          const voice = bars[prior.index]!.voices[destVoice]!;
          const events = voice.events.slice();
          events[events.length - 1] = unlink(prior.event);
          save(prior.index, { ...voice, events });
        }
      }
      if (linked(destWindow.entries.at(-1)?.event)) checkLinks(stats, action);

      let items: Entry[];
      if (copy) {
        overwritten(destWindow, stats);
        items = duplicate(source.entries, from, to, wanted, delta, stats);
        overlay(destWindow.entries, items, layers.filter(k => !wanted.has(k)), stats);
      } else {
        overwritten(source, stats);
        items = [];
        if (action.kind === "remove" && compare(reach, duration) > 0) {
          const tail = segments(input, area.to, subtract(reach, duration));
          items = readWindow(input, sourceVoice, tail).entries;
          guardJumps(items);
          const end = items.at(-1)!;
          if (linked(end.event)) end.event = unlink(end.event);
        }
        items.push(erase(duration));
      }
      writeTimeline(destWindow, items, stats, save);
      const context = bars.slice(Math.max(0, begin.index - 1), destWindow.slices.at(-1)!.index + 2);
      const invalid = invalidTies(context.flatMap(m => m.voices[destVoice]?.events ?? []));
      if (invalid.some(id => stats.ids.has(id))) throw new Error("Há uma ligadura sem destino válido na região.");
    }
  }
  const { cursor } = focusPoint;
  if (!cursor) throw new Error("Não há notas ou sinais do filtro escolhido nessa região.");
  const parts = p.score.parts.map(part => {
    const own = changed.get(part);
    if (!own && !part.staves?.some(staff => changed.has(staff))) return part;
    const result = { ...part, measures: own ?? part.measures };
    if (part.staves) result.staves = part.staves.map(s => changed.has(s) ? { ...s, measures: changed.get(s)! } : s);
    return result;
  });
  const project = { ...p, score: { ...p.score, parts } };
  project.layouts=checkPositions(project.score,project.layouts,true);
  parseProject(project);
  return {
    project, ...cursor, ids: [...stats.ids], duration, summary: description(all[0]!.measures, area, action, first, dest),
    requiresConfirmation: stats.confirm, affected: stats.ids.size, replaced: stats.replaced,
    warnings: [...stats.warnings], sounds: stats.sounds,
  };
}
