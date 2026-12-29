import { parseProject, type Project } from "../archive";
import { validateTab } from "../instruments/tab";
import type { Instrument } from "../instruments/profile";
import { partFor, staffs, type MusicEvent, type Staff, type Voice } from "../model";
import { resolveMix } from "../play/mix";
import { timeline } from "../play/timeline";
import type { VoiceBlock, VoiceConflict, VoiceMerge } from "../polyphony";
import { compare, subtract, type Fraction } from "../time";
import { finish, linked, newId, rest, type segments } from "./interval";

type Note = Extract<MusicEvent, { kind: "note" }>;
type Source = { note: Note; voice: number; previous?: MusicEvent | undefined; next?: MusicEvent | undefined };
type Span = ReturnType<typeof segments>[number];
type Issue = (source: Source, reason: string) => void;

function notes(staff: Staff, index: number, voice: number): Source[] {
  const bars = staff.measures;
  const line = bars[index]!.voices[voice]!.events;
  return line.flatMap((note, i) => note.kind === "rest" ? [] : [{
    note, voice,
    previous: line[i-1] ?? bars[index-1]?.voices[voice]?.events.at(-1),
    next: line[i+1] ?? bars[index+1]?.voices[voice]?.events[0],
  }]);
}

const ties = (s: Source) => linked(s.previous) || linked(s.note);
const positions = (n: Note) => n.extraTabs ?? n.extra?.map(() => null) ?? [];

/** A nota principal conserva o ID do destino. Alturas adicionais não têm
 * campos próprios para texto, enarmonia, técnica ou articulação. */
function join(base: Source, item: Source, profile: Instrument): string | undefined {
  const a = base.note, b = item.note;
  if (profile.percussion || a.hit || b.hit) return "Mantenha golpes simultâneos de percussão em vozes separadas.";
  if (ties(base) || ties(item)) return "Um acorde novo pode mudar a execução da ligadura.";
  if (a.tuplet || b.tuplet) return "Mantenha a quiáltera na voz de origem.";
  if (a.crossStaff !== b.crossStaff || a.stem !== b.stem || a.head !== b.head || a.beam !== b.beam ||
      a.gate !== b.gate || a.grace || b.grace || a.marks?.length || b.marks?.length ||
      b.accidental || b.lyric || b.lyrics?.some(Boolean) || b.text || b.chord || b.chordAnalysis || b.chordReview || b.diagram)
    return "A grafia, a execução ou os sinais individuais não cabem no mesmo acorde.";
  const extra = [...(a.extra ?? []), b.midi, ...(b.extra ?? [])];
  if (extra.length > 15) return "O acorde excederia o limite de 16 alturas.";
  if (new Set([a.midi, ...extra]).size !== extra.length + 1) return "Um uníssono perderia um ataque no acorde.";
  const chord = { ...a, extra };
  if (a.extraTabs || b.tab || b.extraTabs) {
    chord.extraTabs = [...positions(a), b.tab ?? null, ...positions(b)];
    try {
      validateTab(profile, chord);
    } catch {
      return "A mesma corda não pode receber duas alturas. Reveja a TAB.";
    }
  }
  Object.assign(a, chord);
}

function languages(source: Voice, dest: Voice, note: Note) {
  const syllables = note.lyrics ?? (note.lyric ? [note.lyric] : []);
  for (const [verse, syllable] of syllables.entries()) {
    if (!syllable) continue;
    const from = source.lyricLanguages?.[verse], to = dest.lyricLanguages?.[verse];
    if (from && to && from.toLowerCase() !== to.toLowerCase())
      return "O idioma da estrofe " + (verse + 1) + " difere na voz de destino.";
    if (from && !to) {
      const codes = dest.lyricLanguages ??= [];
      while (codes.length <= verse) codes.push(null);
      codes[verse] = from;
    }
  }
}

/** Interseção de duas sequências ordenadas. Dividir somente pausas livres
 * e conservar o ID do trecho que ainda começa no mesmo instante. */
function fill(dest: Voice, notes: Source[], changed: Set<string>, issue: Issue) {
  const result: MusicEvent[] = notes.map(item => item.note);
  let first = 0;
  for (const e of dest.events) {
    if (e.kind !== "rest") continue;
    const end = finish(e);
    let start = e.start;
    while (first < notes.length && compare(finish(notes[first]!.note), start) <= 0) first++;
    function fragment(stop: Fraction) {
      if (compare(start, stop) >= 0) return;
      if (!compare(start, e.start) && !compare(stop, end)) result.push(e);
      else result.push({ ...e, id: !compare(start, e.start) ? e.id : newId(), start, duration: subtract(stop, start) });
    }
    for (let i = first; i < notes.length; i++) {
      const item = notes[i]!;
      if (compare(item.note.start, end) >= 0) break;
      if (!changed.has(item.note.id)) continue;
      if (e.hidden || e.text || e.marks?.length || e.tuplet || e.beam) {
        issue(item, "Há uma pausa oculta, agrupada ou com sinais no destino.");
        break;
      }
      fragment(item.note.start);
      start = finish(item.note);
    }
    fragment(end);
  }
  dest.events = result.sort((a,b) => compare(a.start, b.start));
}

type Tone = ReturnType<typeof timeline>["tracks"][number]["voices"][number][number];

/** A nota pode herdar intensidade e timbre de compassos distantes. Comparar
 * a parte inteira também detecta um sinal movido que afete notas posteriores.
 * Na união de acordes só a identidade das alturas adicionais pode mudar. */
function differentSound(before: Project, after: Project, partId: string, combined: Map<string, string>) {
  const mix = resolveMix(before, {}, "full", [partId]);
  const key = (t: Tone) => [combined.get(t.id) ?? t.id, t.midi, t.start, t.end,
    t.velocity, t.program, Boolean(t.ornament)].join("|");
  for (const linear of [false, true]) {
    const expected = new Map<string, { count: number; id: string }>();
    const original = timeline(before, 0, linear, mix);
    for (const voice of original.tracks[0]!.voices) for (const tone of voice) {
      const signature = key(tone);
      const saved = expected.get(signature);
      if (saved) saved.count++;
      else expected.set(signature, { count: 1, id: tone.id });
    }
    const result = timeline(after, 0, linear, mix);
    for (const voice of result.tracks[0]!.voices) for (const tone of voice) {
      const signature = key(tone);
      const saved = expected.get(signature);
      if (!saved) return tone.id;
      if (--saved.count === 0) expected.delete(signature);
    }
    if (expected.size) return expected.values().next().value!.id;
    // Se a rota já foi linear, comparar as duas leituras seria redundante.
    if (original.bars.length === before.score.parts[0]!.measures.length &&
        original.bars.every((bar, i) => bar.index === i)) break;
  }
}

function expressionIssue(before: Project, after: Project, id: string, voices: number[], combined: Map<string, string>) {
  const staff = staffs(before.score).find(s => s.id === id)!;
  // Sem sinais não há expressão de voz acumulada no trecho.
  if (!staff.measures.some(bar => voices.some(v => bar.voices[v]?.events.some(e => e.marks?.length)))) return;
  const changed = differentSound(before, after, partFor(before.score, id).id, combined);
  if (!changed) return;
  for (const [index, bar] of staff.measures.entries()) for (const voice of voices) {
    const note = bar.voices[voice]?.events.find(e => e.id === changed);
    if (note) return { index, voice, at: note.start,
      reason: "A fusão mudaria a execução desta nota. Confira a dinâmica, o programa MIDI e as ligaduras das duas vozes." };
  }
  throw new Error("A fusão altera a execução de outra voz. Confira o trecho.");
}

export function mergeNotes(p: Project, staffId: string, spans: Span[], voices: number[], target: number): VoiceMerge | VoiceBlock {
  const draft = structuredClone(p);
  const staff = staffs(draft.score).find(s => s.id === staffId)!;
  const instrument = partFor(draft.score, staffId).instrumentId;
  const profile = draft.instruments.find(i => i.id === instrument);
  if (!profile) throw new Error("Falta o instrumento da pauta.");
  const conflicts: VoiceConflict[] = [];
  const included = new Set<string>();
  const combined = new Map<string, string>();
  // Levantar as duas pontas das ligações antes de substituir qualquer nota
  // por pausa. Uma ponta pode estar no último tempo da barra anterior.
  const bars = spans.map(({ index, start, end }) => {
    const source = voices.flatMap(v => notes(staff, index, v)).filter(({ note }) =>
      compare(note.start, end) < 0 && compare(finish(note), start) > 0);
    for (const { note } of source) included.add(note.id);
    return { index, start, end, source, existing: notes(staff, index, target) };
  });
  if (!included.size) throw new Error("Nenhuma nota para fundir no trecho escolhido.");

  let moved = 0, joined = 0;
  const ids: string[] = [];
  let first: { voiceId: string; start: Fraction } | undefined;
  for (const { index, start, end, source, existing } of bars) {
    if (!source.length) continue;
    const before = conflicts.length;
    const bar = staff.measures[index]!;
    const dest = bar.voices[target]!;
    const issue: Issue = (item, reason) => {
      conflicts.push({ index, voice: item.voice, at: item.note.start, reason });
    };
    const candidates = source.filter(item => {
      const { note, previous, next } = item;
      let reason: string | undefined;
      if (compare(note.start, start) < 0 || compare(finish(note), end) > 0)
        reason = "O limite do trecho corta uma nota. Inclua a duração inteira.";
      else if (note.tuplet) reason = "Preserve o grupo de quiáltera na voz de origem.";
      else if ((linked(previous) && !included.has(previous!.id)) || (linked(note) && (!next || !included.has(next.id))))
        reason = "A fusão cortaria uma ligadura. Inclua as duas pontas.";
      else reason = languages(bar.voices[item.voice]!, dest, note);
      if (reason) issue(item, reason);
      return !reason;
    });

    const changed = new Set<string>();
    const slots: Source[] = [];
    // Empates preservam primeiro a nota que já estava no destino.
    const events = [...existing, ...candidates].sort((a,b) => compare(a.note.start, b.note.start));
    for (const item of events) {
      const base = slots.at(-1);
      if (!base || compare(item.note.start, finish(base.note)) >= 0) {
        slots.push(item);
        if (item.voice !== target) {
          changed.add(item.note.id);
          moved++;
        }
        continue;
      }
      if (compare(item.note.start, base.note.start) || compare(item.note.duration, base.note.duration)) {
        issue(item.voice === target ? base : item, "Sobreposição de ritmos. Para formar um acorde, iguale o início e a duração.");
        continue;
      }
      const error = join(base, item, profile);
      if (error) issue(item, error);
      else {
        changed.add(base.note.id);
        combined.set(item.note.id, base.note.id);
        joined++;
      }
    }
    if (conflicts.length !== before) continue;
    fill(dest, slots, changed, issue);
    for (const v of voices) {
      const line = bar.voices[v]!;
      line.events = line.events.map(e => included.has(e.id) ? { ...rest(e.duration), start: e.start } : e);
    }
    for (const { note } of slots) if (changed.has(note.id)) {
      first ??= { voiceId: dest.id, start: note.start };
      ids.push(note.id);
    }
  }
  if (conflicts.length) return { kind: "blocked", conflicts };
  if (!first) throw new Error("Nenhuma nota para fundir no trecho escolhido.");
  const changed = expressionIssue(p, draft, staffId, [...voices, target], combined);
  if (changed) return { kind: "blocked", conflicts: [changed] };
  draft.score.revision++;
  return { kind: "merge", project: parseProject(draft), ids, ...first, moved, joined };
}
