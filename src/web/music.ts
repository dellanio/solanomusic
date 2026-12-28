import type { Measure, MusicEvent, Voice } from "../core/model";
import type { Project } from "../core/archive";
import { freshMeasures, materializeBlocks } from "../core/exercises";
import { compare, fraction, subtract, sum, type Fraction } from "../core/time";
import { insert } from "../core/insert";
import { partFor, staffs, validateGrid, validateScore, type Staff, type Part } from "../core/model";
import { catalog, profile, type Instrument } from "../core/instruments/profile";

export const uid = () => crypto.randomUUID();
export { profile };
export const instruments = catalog.map(p => [p.id, p.name, p.writtenOffset] as const);

export function instrumentFor(p: Project, staffId: string) {
  const part = partFor(p.score, staffId);
  const current = p.instruments.find(i => i.id === part.instrumentId);
  if (!current) throw new Error("Perfil da pauta indisponível.");
  return current;
}

export function staffOf(p: Project, voiceId: string) {
  const staff = staffs(p.score).find(s => s.measures.some(m => m.voices.some(v => v.id === voiceId)));
  if (!staff) throw new Error("Escolha uma voz da grade.");
  return staff;
}
export const ratio = (f: Fraction) => f[0] / f[1];
export const lengthOf = (m: Measure) => m.pickup ?? m.meter;
const rest = (start: Fraction, duration: Fraction): MusicEvent => ({
  kind: "rest",
  id: uid(),
  hidden: false,
  start,
  duration,
});

export function blank(meter: Fraction = [4, 4], count = 4): Measure {
  return {
    id: uid(),
    meter,
    voices: Array.from({ length: count }, () => ({
      id: uid(),
      events: [rest([0, 1], fraction(...meter))],
    })),
  };
}
export function blankStaff(reference: Measure[], clef: Measure["clef"]): Staff {
  const measures = reference.map((m, index) => {
    const result = blank(m.meter, 4);
    if (m.pickup) {
      result.pickup = m.pickup;
      for (const v of result.voices) v.events[0]!.duration = m.pickup;
    }
    if (m.key) result.key = m.key;
    if (m.bar) result.bar = m.bar;
    if (m.bpm) result.bpm = m.bpm;
    if (m.tempoUnit) result.tempoUnit = m.tempoUnit;
    if (m.tempoTo) result.tempoTo = m.tempoTo;
    if (m.groups) result.groups = [...m.groups];
    if (m.startNumber !== undefined) result.startNumber = m.startNumber;
    if (!index && clef) result.clef = clef;
    return result;
  });
  return { id: uid(), measures };
}

export function addPart(p: Project, item: Instrument, reference = p.score.parts[0]?.measures) {
  if (!reference?.length) throw new Error("Faltam os compassos de referência.");
  const profile = p.instruments.find(i => i.id === item.id);
  const inst = profile ?? structuredClone(item);
  if (!profile) p.instruments.push(inst);
  const part: Part = { ...blankStaff(reference, inst.clef), instrumentId: inst.id };
  if (inst.grand) part.staves = [blankStaff(reference, "bass")];
  p.score.parts.push(part);
  return part;
}

export function createScore(title: string, instrument: string | string[], count = 8): Project {
  const keys = typeof instrument === "string" ? [instrument] : instrument;
  if (!Number.isInteger(count) || count < 1 || count > 4096 || !keys.length)
    throw new Error("Escolha instrumentos e uma quantidade válida de compassos.");
  const p: Project = {
    score: { id: uid(), title, revision: 0, parts: [] },
    instruments: [],
    layouts: { view: "written", bpm: 96, breaks: [] },
  };
  const grid = Array.from({ length: count }, () => blank());
  for (const key of keys) addPart(p, profile(key), grid);
  p.layouts.breaks = [p.score.parts[0]!.measures[0]!.id];
  return p;
}

// Exercícios de pulsação originais. Os inteiros expressam colcheias, o sinal indica pausas.
export function demo() {
  const p = createScore("Estudos de ritmo", "clarinet", 12);
  p.score.id = "aula-ritmo";
  const measures = p.score.parts[0]!.measures;
  const patterns = [
    [1, 1, 1, 1, 2, 2],
    [-2, 1, 1, 2, 2],
    [2, 2, -2, 2],
    [2, 1, 1, 2, 2],
    [2, 2, 2, 2],
    [1, 1, 2, 1, 1, 2],
    [2, -2, 2, 2],
    [4, 2, 2],
  ];
  [
    [0, 1, 0, 2],
    [2, 0, 6, 5],
    [5, 4, 3, 7],
  ]
    .flat()
    .forEach((key, i) => {
      const m = measures[i]!;
      let t = 0;
      m.voices[0]!.events = patterns[key]!.map((n) => {
        const start = fraction(t, 8),
          duration = fraction(Math.abs(n), 8);
        t += Math.abs(n);
        return n < 0 ? rest(start, duration) : { id: uid(), kind: "note", midi: 62, start, duration };
      });
      if (i % 4 === 3) m.bar = "end";
    });
  p.layouts.breaks = measures.filter((_, i) => i % 4 === 0).map((m) => m.id);
  return p;
}

export function sections(p: Project) {
  const list: Measure[][] = [];
  for (const m of p.score.parts[0]!.measures) {
    if (!list.length || p.layouts.breaks.includes(m.id)) list.push([]);
    list.at(-1)!.push(m);
  }
  return list;
}
export type Row = { group: number; first: boolean; measures: Measure[] };
export function paginate(p: Project, columns: number) {
  const pages: Row[][] = [[]];
  sections(p).forEach((group, index) => {
    let clef: Measure["clef"] = "treble",
      key = "C";
    const rows = group.map((m) => {
      clef = m.clef ?? clef;
      key = m.key ?? key;
      return { ...m, clef, key };
    });
    for (let i = 0; i < rows.length; i += columns) {
      if (pages.at(-1)!.length === 4) pages.push([]);
      pages.at(-1)!.push({ group: index, first: i === 0, measures: rows.slice(i, i + columns) });
    }
  });
  return pages;
}
function grouped(p: Project) {
  const lengths = sections(p).map(group => group.length);
  return staffs(p.score).map(staff => {
    let start = 0;
    const groups = lengths.map(length => {
      const measures = staff.measures.slice(start, start + length);
      start += length;
      return measures;
    });
    return {staff, groups};
  });
}

function setGroups(p: Project, staff: Staff, groups: Measure[][]) {
  staff.measures = groups.flat();
  if (staff === p.score.parts[0]) p.layouts.breaks = groups.map(group => group[0]!.id);
}

export function reorder(p: Project, from: number, to: number) {
  const blocks=materializeBlocks(p);
  if (!blocks[from] || !blocks[to]) throw new Error("Posição inválida.");
  blocks.splice(to,0,...blocks.splice(from,1));
  for (const {staff,groups} of grouped(p)) {
    if (!groups[from] || !groups[to]) throw new Error("Posição inválida.");
    groups.splice(to, 0, ...groups.splice(from, 1));
    setGroups(p, staff, groups);
  }
}
export function duplicate(p: Project, index: number) {
  const blocks=materializeBlocks(p);
  if (!blocks[index]) throw new Error("Exercício inexistente.");
  if (blocks.length>=128) throw new Error("A folha aceita até 128 exercícios.");
  blocks.splice(index+1,0,{...blocks[index]!,id:uid()});
  for (const {staff,groups} of grouped(p)) {
    groups.splice(index + 1, 0, freshMeasures(groups[index]!));
    setGroups(p, staff, groups);
  }
}

export function appendExercise(p: Project, activeId: string) {
  const parts = staffs(p.score);
  const blocks=materializeBlocks(p);
  if (blocks.length>=128) throw new Error("A folha aceita até 128 exercícios.");
  if (!parts.some(line=>line.id===activeId)) throw new Error("Pauta indisponível.");
  const initial=parts[0]!.measures[0]!.id;
  if (!p.layouts.breaks.includes(initial)) p.layouts.breaks.unshift(initial);
  for (const staff of parts) {
    const sample=staff.measures[0]!;
    for(let i=0;i<2;i++) {
      const bar=blank([4,4],sample.voices.length);
      if (i===0) bar.clef=sample.clef??instrumentFor(p,staff.id).clef??"treble";
      sample.voices.forEach((v,j)=>{if(v.name) bar.voices[j]!.name=v.name;});
      staff.measures.push(bar);
    }
  }
  blocks.push({id:uid(),title:""});
  p.layouts.breaks.push(parts[0]!.measures.at(-2)!.id);
  return parts.find(s => s.id === activeId)!.measures.at(-2)!.voices[0]!.id;
}

export function locate(p: Project, voiceId: string, at: Fraction) {
  for (const m of staffOf(p, voiceId).measures) {
    const v = m.voices.find((v) => v.id === voiceId);
    if (v) {
      const e = v.events.find(
        (e) => compare(e.start, at) <= 0 && compare(sum([e.start, e.duration]), at) > 0,
      );
      return { m, v, e: e ?? v.events[0]! };
    }
  }
  throw new Error("Selecione uma posição na pauta.");
}

function annotated(e: MusicEvent) {
  return Boolean(e.text || e.marks?.length);
}

export function changeMeter(m: Measure, meter: Fraction) {
  const limit = m.pickup ?? fraction(...meter);
  const voices = m.voices.map((v) => {
    const events = v.events.filter((e) => {
      if (compare(sum([e.start, e.duration]), limit) <= 0) return true;
      if (e.tuplet) throw new Error("A nova fórmula cortaria uma tercina.");
      if (e.kind === "note")
        throw new Error("Há notas após o fim do novo compasso. Ajuste a escrita antes de mudar a fórmula.");
      if (compare(e.start, limit) < 0) return true;
      if (annotated(e)) throw new Error("A nova fórmula apagaria uma pausa com anotações.");
      return false;
    });
    const last = events.at(-1)!;
    const end = sum([last.start, last.duration]);
    if (compare(end, limit) < 0) events.push(rest(end, subtract(limit, end)));
    if (compare(end, limit) > 0)
      events[events.length - 1] = { ...last, duration: subtract(limit, last.start) };
    return { ...v, events };
  });
  if (meter[0] !== m.meter[0] || meter[1] !== m.meter[1]) delete m.groups;
  Object.assign(m, { meter, voices });
}

// A edição ocorre sempre numa cópia de trabalho. Só pausas livres podem ser ocupadas.
export function writeAt(v: Voice, start: Fraction, duration: Fraction, midi: number | null) {
  const existing = v.events.find((e) => compare(e.start, start) === 0);
  const end = sum([start, duration]);
  for (const e of v.events) {
    if (compare(e.start, end) >= 0) break;
    if (compare(sum([e.start, e.duration]), start) <= 0) continue;
    if (e.tuplet) throw new Error("A duração escolhida cortaria uma tercina.");
    if (e.kind === "rest" && compare(e.start, start) > 0 && annotated(e))
      throw new Error("A duração escolhida ocuparia outra pausa com anotações.");
  }
  const id = uid();
  const measure = { id: "measure", meter: sum(v.events.map((e) => e.duration)), voices: [v] };
  const single = {
    id: "score",
    title: "",
    revision: 0,
    parts: [{ id: "part", instrumentId: "local", measures: [measure] }],
  };
  if (existing?.kind === "note") throw new Error("Essa posição já tem uma nota.");
  const previousIds = new Set(v.events.map((e) => e.id));
  const result = insert(single, { voiceId: v.id, id, start, duration, midi: midi ?? 60 });
  v.events = result.parts[0]!.measures[0]!.voices[0]!.events.map((e) => {
    if (e.id === id) {
      const written: MusicEvent = midi === null ? { ...rest(start, duration), id } : e;
      if (existing?.marks) written.marks = existing.marks;
      if (existing?.text !== undefined) written.text = existing.text;
      return written;
    }
    // O texto e os sinais pertencem ao início original, nunca à sobra da pausa.
    if (e.kind === "rest" && (!previousIds.has(e.id) || e.id === existing?.id))
      return { ...rest(e.start, e.duration), hidden: e.hidden };
    return e;
  });
  return id;
}

export function resize(v: Voice, e: MusicEvent, duration: Fraction) {
  if (e.tuplet) throw new Error("A duração pertence a uma tercina.");
  if (compare(duration, e.duration) === 0) return;
  const original = v.events;
  v.events = v.events.map((x) => (x === e ? rest(e.start, e.duration) : x));
  try {
    const id = writeAt(v, e.start, duration, e.kind === "note" ? e.midi : null);
    v.events = v.events.map((x) => (x.id === id ? { ...e, duration } : x));
  } catch (err) {
    v.events = original;
    throw err;
  }
}

const dynamics = new Set(["pppp", "ppp", "pp", "p", "mp", "mf", "f", "ff", "fff", "ffff", "sfz", "fp"]);
export function allEvents(p: Project) {
  return staffs(p.score).flatMap(s => s.measures.flatMap(m => m.voices.flatMap(v => v.events)));
}
export function mark(p: Project, ids: string[], sign: string) {
  const selected = allEvents(p).filter((e) => ids.includes(e.id));
  if (!selected.length) throw new Error("Selecione uma nota ou pausa.");
  const remove = selected.every((e) => e.marks?.includes(sign));
  for (const e of selected) {
    e.marks = (e.marks ?? []).filter((m) => m !== sign && !(dynamics.has(sign) && dynamics.has(m)));
    if (!remove) e.marks.push(sign);
  }
}
export function validate(p: Project) {
  validateGrid(p.score);
  validateScore(p.score);
  if (!p.score.parts[0]?.measures.length) throw new Error("É preciso manter um compasso.");
}
