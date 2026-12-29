import { fraction, compare, type Fraction } from "../core/time";
import { connect, invalidTies } from "../core/ties";
import { setBeam } from "../core/groups";
import { makeTriplet } from "../core/region";
import type { Project } from "../core/archive";
import { staffs, type Measure, type MusicEvent } from "../core/model";
import type { Command } from "./catalog";
import { locate, staffOf, allEvents, blank, changeMeter, writeAt, mark, resize } from "./music";
import { spellPitch } from "./engrave";

export type Position = { voiceId: string; start: Fraction; ids: string[] };
export type Input = { unit: number; dots: number; rest: boolean };
export const defaults = { unit: 4, dots: 0, rest: false };
export function duration({ unit, dots }: Input) {
  if (!Number.isInteger(dots) || dots<0 || dots>3 || unit<0.5 || unit>128 ||
      !Number.isInteger(Math.log2(unit))) throw new Error("Duração ou pontos de aumento inválidos.");
  return fraction((2 ** (dots + 1) - 1)*2, (unit*2) * 2 ** dots);
}
export function startAt(p: Project, showExample = false): Position {
  const ms = p.score.parts[0]!.measures;
  const v = (showExample && ms[1] ? ms[1] : ms[0]!).voices[0]!;
  const e = showExample
    ? (v.events.find((e) => e.kind === "note" && compare(e.start, [1, 2]) === 0) ?? v.events[0]!)
    : v.events[0]!;
  return { voiceId: v.id, start: e.start, ids: showExample ? [e.id] : [] };
}
export function selectedPosition(p: Project, id: string): Position {
  for (const m of staffs(p.score).flatMap(staff => staff.measures))
    for (const v of m.voices) {
      const e = v.events.find((e) => e.id === id);
      if (e) return { voiceId: v.id, start: e.start, ids: [id] };
    }
  return startAt(p);
}
function asRest(e: MusicEvent): MusicEvent {
  const rest: MusicEvent = { kind: "rest", id: e.id, start: e.start, duration: e.duration, hidden: false };
  if (e.tuplet) rest.tuplet = e.tuplet;
  if (e.ratio) rest.ratio = { ...e.ratio };
  if (e.text !== undefined) rest.text = e.text;
  const marks = e.marks?.filter((mark) => mark !== "tie" && mark !== "slur");
  if (marks?.length) rest.marks = marks;
  return rest;
}
export function notesOf(p: Project, voice: number, voiceId?: string) {
  const staff = voiceId ? staffOf(p,voiceId) : p.score.parts[0]!;
  return staff.measures.flatMap(m => m.voices[voice]?.events ?? []);
}
export function checkTies(p: Project) {
  return staffs(p.score).some(staff => {
    const count = staff.measures.reduce((max,m)=>Math.max(max,m.voices.length), 0);
    for (let i = 0; i < count; i++) {
      const line = staff.measures.flatMap(m => m.voices[i]?.events ?? []);
      if (invalidTies(line).length) return true;
    }
    return false;
  });
}

export function put(p: Project, pos: Position, input: Input, midi: number): Position {
  const { v, e } = locate(p, pos.voiceId, pos.start);
  if (!input.rest && (!Number.isInteger(midi) || midi < 0 || midi > 127))
    throw new Error("Altura fora do intervalo MIDI.");
  if (e.kind === "note") {
    if (input.rest) v.events[v.events.indexOf(e)] = asRest(e);
    else {
      e.midi = midi;
      delete e.accidental;
    }
    return { ...pos, ids: [e.id] };
  }
  if (e.tuplet) {
    // A quiáltera já define a posição e a duração deste membro.
    if (!input.rest) {
      const { hidden, ...event } = e;
      v.events[v.events.indexOf(e)] = { ...event, kind: "note", midi };
    }
    return { ...pos, start: e.start, ids: [e.id] };
  }
  const id = writeAt(v, pos.start, duration(input), input.rest ? null : midi);
  return { ...pos, ids: [id] };
}

export function accidental(e: MusicEvent, sign: string, offset: number) {
  if (e.kind !== "note") throw new Error("Selecione uma nota para aplicar o acidente.");
  const alteration: Record<string, number> = { "##": 2, "#": 1, n: 0, "": 0, b: -1, bb: -2 };
  const old = spellPitch(e.midi + offset, "C", e.accidental).sign;
  e.midi = e.midi - (alteration[old] ?? 0) + (alteration[sign] ?? 0);
  if (e.midi < 0 || e.midi > 127) throw new Error("Altura fora do intervalo MIDI.");
  e.accidental = sign as typeof e.accidental;
}
export function edit(p: Project, pos: Position, cmd: Command, offset: number, input: Input): Position {
  const { v, e, m } = locate(p, pos.voiceId, pos.start);
  const { value, kind } = cmd;
  const ids = pos.ids.length ? pos.ids : [e.id];
  const target = allEvents(p).filter((ev) => ids.includes(ev.id));
  const ms = staffOf(p, pos.voiceId).measures;
  const column = staffs(p.score).map(s => s.measures[ms.indexOf(m)]!);
  if (kind === "head" || kind === "stem") {
    const notes = target.filter((x) => x.kind === "note");
    if (!notes.length) throw new Error("Selecione uma nota para mudar a grafia.");
    for (const x of notes) {
      if (kind === "head") {
        if (value === "normal") delete x.head;
        else x.head = value as NonNullable<typeof x.head>;
      } else if (value === "auto") delete x.stem;
      else x.stem = value as "up" | "down";
    }
  } else if (kind === "mark") {
    if ((value === "tie" || value === "slur") && !e.marks?.includes(value)) {
      const line = notesOf(p, m.voices.indexOf(v), v.id);
      const next = line[line.indexOf(e) + 1];
      if (!next) throw new Error("Adicione uma nota depois da seleção.");
      Object.assign(e, connect(e, next, value));
    } else mark(p, ids, value);
  } else if (kind === "clef") m.clef = value as Measure["clef"];
  else if (kind === "bar") for (const bar of column) bar.bar = value as Measure["bar"];
  else if (kind === "key") for (const bar of column) bar.key = value;
  else if (kind === "meter") {
    const [n, d] = value.split("/").map(Number);
    // Validar a coluna inteira antes de alterar qualquer pauta.
    const changed = column.map(bar => structuredClone(bar));
    for (const bar of changed) changeMeter(bar, [n!, d!]);
    column.forEach((bar, i) => {
      if (!changed[i]!.groups) delete bar.groups;
      Object.assign(bar, changed[i]);
    });
    return { voiceId: v.id, start: [0, 1], ids: [] };
  } else if (kind === "duration" || kind === "dots") {
    resize(v, e, duration(input));
  } else if (kind === "accidental") target.forEach((x) => accidental(x, value, offset));
  else if (value === "clearMarks")
    target.forEach((x) => {
      delete x.marks;
    });
  else if (value === "erase") {
    for (const bar of staffs(p.score).flatMap(s => s.measures))
      for (const voice of bar.voices)
        voice.events = voice.events.map((x) =>
          ids.includes(x.id) ? (x.kind === "note" ? asRest(x) : { ...x, hidden: !x.hidden }) : x,
        );
  } else if (value === "beamJoin" || value === "beamBreak" || value === "beamAuto") {
    setBeam(p, ids, value === "beamJoin" ? "join" : value === "beamBreak" ? "break" : "auto");
  } else if (value === "triplet") {
    p.score = makeTriplet(p.score, e.id);
    const first = locate(p, v.id, e.start).e;
    return { ...pos, ids: [first.id] };
  } else if (value === "addMeasure") {
    const index = ms.indexOf(m);
    for (const staff of staffs(p.score)) {
      const bar = staff.measures[index]!;
      const addition = blank(bar.meter, bar.voices.length);
      if (bar.bar === "end") {
        addition.bar = bar.bar;
        delete bar.bar;
      }
      staff.measures.splice(index + 1, 0, addition);
    }
    return {voiceId: ms[index+1]!.voices[m.voices.indexOf(v)]!.id, start: [0,1], ids: []};
  } else throw new Error("Selecione o destino do comando.");
  return { ...pos, ids };
}
