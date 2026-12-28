import { parseProject, type Project } from "../../core/archive";
import type { Measure, MusicEvent } from "../../core/model";
import { fraction, type Fraction } from "../../core/time";
import type { Attacks, PartReview } from "./review";
import { reviewMidiPart, type MidiOrigin, type MidiOrigins } from "./midi-review";
import { countProject, emptyCounts, type XmlReport } from "./diff";

export type MidiGrid = 8 | 12 | 16 | 24 | 32;
const grids: MidiGrid[] = [8, 12, 16, 24, 32];
const units = 192; // Subdivisão inteira para todas as grades e fórmulas até 1/64.

export type MidiTrack = {
  name: string;
  channels: number[];
  notes: number;
  percussion: boolean;
  parts: { partId: string; channel: number; program: number; splitAt?: number }[];
};

export type MidiPreview = {
  project: Project;
  format: "midi";
  version: "0" | "1";
  ppq: number;
  grid: MidiGrid;
  splitAt?: number;
  tracks: MidiTrack[];
  alternatives: { grid: MidiGrid; changed: number; errorTicks: number }[];
  report: XmlReport & { parts: PartReview[]; attacks: Attacks };
};

type RawNote = {
  midi: number;
  channel: number;
  start: number;
  end: number;
  velocity: number;
  program: number;
};
type Change = { tick: number; bpm?: number; meter?: Fraction };
type BarSpan = { start: number; end: number; meter: Fraction; bpm: number };
type GridNote = RawNote & { extra: number[]; before: MidiOrigin[] };
type Warn = (message: string) => void;

function rejectMidi(reason: string, status = 422): never {
  throw Object.assign(new Error("MIDI — " + reason), { status });
}

function stream(bytes: Uint8Array) {
  let offset = 0;
  function take(count: number) {
    if (offset + count > bytes.length) rejectMidi("arquivo ou faixa incompleta.");
    const result = bytes.subarray(offset, offset + count);
    offset += count;
    return result;
  }
  function byte() {
    if (offset >= bytes.length) rejectMidi("evento incompleto.");
    return bytes[offset++]!;
  }
  function integer(count: number) {
    let value = 0;
    for (const b of take(count)) value = value * 256 + b;
    return value;
  }
  function variable() {
    let value = 0;
    for (let i = 0; i < 4; i++) {
      const b = byte();
      value = value * 128 + (b & 127);
      if (b < 128) return value;
    }
    return rejectMidi("intervalo ou comprimento inválido.");
  }
  return { take, byte, integer, variable, done: () => offset === bytes.length };
}

function parseSmf(bytes: Uint8Array, warn: Warn, loss: Warn) {
  if (bytes.byteLength > 8 * 1024 * 1024) rejectMidi("o arquivo ultrapassa 8 MiB.", 413);
  const input = stream(bytes);
  if (input.integer(4) !== 0x4d546864 || input.integer(4) !== 6) rejectMidi("cabeçalho MThd inválido.");
  const format = input.integer(2);
  const count = input.integer(2);
  const ppq = input.integer(2);
  if (format > 1) rejectMidi("escolha um arquivo de tipo 0 ou 1.");
  if (!count || (!format && count !== 1)) rejectMidi("quantidade de faixas incompatível com o tipo.");
  if (count > 256) rejectMidi("o arquivo ultrapassa 256 faixas.", 413);
  if (!ppq || ppq >= 32768) rejectMidi("use pulsos por semínima em vez do relógio SMPTE.");

  const changes: Change[] = [];
  const tracks: MidiTrack[] = [];
  const notes: RawNote[][] = [];
  let end = 0;
  let events = 0;
  let attacks = 0;
  for (let index = 0; index < count; index++) {
    if (input.integer(4) !== 0x4d54726b) rejectMidi("identificador de faixa MTrk inválido.");
    const track = stream(input.take(input.integer(4)));
    const line: RawNote[] = [];
    const programs = new Uint8Array(16);
    const pending = new Map<number, { items: RawNote[]; next: number }>();
    let name = "Faixa " + (index + 1);
    let tick = 0;
    let running = 0;
    let closed = false;
    while (!track.done()) {
      if (++events > 200000) rejectMidi("mais de 200 mil eventos.", 413);
      tick += track.variable();
      if (tick > ppq * 4 * 65536) rejectMidi("duração além do limite de importação.", 413);
      const first = track.byte();
      if (first >= 240) {
        running = 0;
        if (first === 240 || first === 247) {
          track.take(track.variable());
          loss("Mensagens exclusivas do fabricante foram ignoradas.");
          continue;
        }
        if (first !== 255) rejectMidi("mensagem de sistema inválida.");
        const type = track.byte();
        const data = track.take(track.variable());
        if (type === 47) {
          if (data.length || !track.done()) rejectMidi("fim de faixa inválido.");
          closed = true;
          end = Math.max(end, tick);
        } else if (type === 3) {
          if (data.length > 4096) rejectMidi("nome de faixa muito longo.", 413);
          const label = new TextDecoder().decode(data).replace(/[\x00-\x1f\x7f]/g, " ").trim();
          if (label.includes("�")) warn("Confira a codificação dos nomes de faixa.");
          if (label.length > 200) warn("Nome de faixa abreviado para 200 caracteres.");
          if (label) name = label.slice(0, 200);
        } else if (type === 81) {
          if (data.length !== 3) rejectMidi("andamento malformado.");
          const micros = stream(data).integer(3);
          const tempo = 60000000 / micros;
          const bpm = Math.round(tempo);
          if (bpm < 20 || bpm > 320) rejectMidi("andamento fora de 20 a 320 bpm.");
          if (Math.abs(tempo - bpm) > 0.001) warn("Andamento arredondado para bpm inteiro.");
          changes.push({ tick, bpm });
        } else if (type === 88) {
          if (data.length !== 4 || !data[0] || data[1]! > 6) rejectMidi("fórmula de compasso inválida.");
          changes.push({ tick, meter: [data[0], 2 ** data[1]!] });
        } else {
          loss("Há metadados sem representação na cópia, como texto ou marcações.");
        }
        continue;
      }

      // O status corrente só vale para mensagens de canal consecutivas.
      if (first >= 128) running = first;
      if (!running) rejectMidi("dado sem status de canal.");
      const kind = running >> 4;
      const ch = running & 15;
      const a = first < 128 ? first : track.byte();
      const b = kind === 12 || kind === 13 ? 0 : track.byte();
      if (a > 127 || b > 127) rejectMidi("valor de canal fora de 0 a 127.");
      const key = ch * 128 + a;
      if (kind === 12) {
        programs[ch] = a;
      } else if (kind === 9 && b) {
        if (++attacks > 30000) rejectMidi("mais de 30 mil ataques.", 413);
        const note = { midi: a, channel: ch + 1, start: tick, end: -1, velocity: b, program: programs[ch]! };
        line.push(note);
        let active = pending.get(key);
        if (!active) {
          active = { items: [], next: 0 };
          pending.set(key, active);
        }
        active.items.push(note);
      } else if (kind === 8 || kind === 9) {
        const active = pending.get(key);
        if (!active) rejectMidi("liberação sem ataque na faixa " + (index + 1) + ".");
        active.items[active.next++]!.end = tick;
        if (active.next === active.items.length) pending.delete(key);
      } else {
        loss("Controladores, pressão e alterações contínuas de altura não foram convertidos.");
      }
    }
    if (!closed) rejectMidi("faixa sem marcador de fim.");
    if (pending.size) rejectMidi("nota sem encerramento na faixa " + (index + 1) + ".");
    const channels = [...new Set(line.map(n => n.channel))].sort((a, b) => a - b);
    tracks.push({ name, channels, notes: line.length, percussion: channels.includes(10), parts: [] });
    notes.push(line);
  }
  if (!input.done()) rejectMidi("dados após a última faixa.");
  if (!attacks) rejectMidi("não há notas para importar.");
  return { format, ppq, end, tracks, notes, changes };
}

function snap(note: RawNote, ppq: number, grid: MidiGrid) {
  const whole = 4 * ppq;
  const start = Math.round(note.start * grid / whole);
  const end = Math.max(start + 1, Math.round(note.end * grid / whole));
  const error = Math.abs(start * whole - note.start * grid) + Math.abs(end * whole - note.end * grid);
  return { start: start * units / grid, end: end * units / grid, error };
}

function compareGrids(notes: RawNote[][], ppq: number) {
  return grids.map(grid => {
    let changed = 0;
    let error = 0;
    for (const line of notes) {
      for (const note of line) {
        const delta = snap(note, ppq, grid).error;
        if (delta) changed++;
        error += delta;
      }
    }
    return { grid, changed, errorTicks: error / grid };
  });
}

function barSpans(changes: Change[], ppq: number, end: number, warn: Warn): BarSpan[] {
  let meter: Fraction = [4, 4];
  let bpm = 120;
  let start = 0;
  let next = 0;
  const bars: BarSpan[] = [];
  const sorted = changes.sort((a, b) => a.tick - b.tick).map(change => {
    const exact = change.tick * units / (4 * ppq);
    if (!Number.isInteger(exact)) warn("Posição de andamento ou fórmula aproximada na grade temporal.");
    return { ...change, at: Math.round(exact) };
  });
  while (start < end) {
    if (bars.length >= 4096) rejectMidi("mais de 4096 compassos.", 413);
    let seenTempo = false;
    let seenMeter = false;
    let tempoConflict = false;
    let meterConflict = false;
    while (next < sorted.length && sorted[next]!.at === start) {
      const change = sorted[next++]!;
      if (change.meter) {
        if (seenMeter && (meter[0] !== change.meter[0] || meter[1] !== change.meter[1])) meterConflict = true;
        meter = change.meter;
        seenMeter = true;
      }
      if (change.bpm !== undefined) {
        if (seenTempo && bpm !== change.bpm) tempoConflict = true;
        bpm = change.bpm;
        seenTempo = true;
      }
    }
    const location = "c. " + (bars.length + 1) + " — ";
    if (tempoConflict) warn(location + "Andamentos conflitantes na mesma posição. Mantido o último valor, " + bpm + " bpm.");
    if (meterConflict) warn(location + "Fórmulas conflitantes na mesma posição. Mantida a última, " + meter.join("/") + ".");
    const natural = start + meter[0] * units / meter[1];
    const limit = Math.min(natural, sorted[next]?.at ?? end, end);
    if (limit < natural && limit < end) warn("Mudança dentro do compasso. Confira os compassos parciais.");
    bars.push({ start, end: limit, meter, bpm });
    start = limit;
  }
  return bars;
}

// Notas simultâneas com a mesma expressão formam acordes. Durações diferentes
// ou uníssonos continuam independentes para não perder ataques ou liberações.
function splitLines(notes: GridNote[]) {
  const lines: GridNote[][] = [];
  for (const note of notes) {
    const chord = lines.map(line => line.at(-1)!).find(n =>
      n.start === note.start && n.end === note.end && n.program === note.program &&
      n.velocity === note.velocity && n.midi !== note.midi && !n.extra.includes(note.midi) &&
      n.extra.length < 15,
    );
    if (chord) {
      chord.extra.push(note.midi);
      chord.before.push(...note.before);
      continue;
    }
    const free = lines.find(line => line.at(-1)!.end <= note.start);
    if (free) free.push(note);
    else {
      if (lines.length === 8) rejectMidi("mais de oito vozes sobrepostas em um canal. Divida a faixa.");
      lines.push([note]);
    }
  }
  return lines;
}

const dynamicSteps = [
  [16, "pppp"], [25, "ppp"], [36, "pp"], [47, "p"], [59, "mp"], [77, "mf"],
  [91, "f"], [105, "ff"], [116, "fff"], [126, "ffff"],
] as const;

function markTriplets(events: MusicEvent[], id: () => string) {
  for (let i = 0; i + 2 < events.length; i++) {
    const e = events[i]!;
    const [n, d] = e.duration;
    if (n !== 1 || (d !== 12 && d !== 24)) continue;
    if ((e.start[0] * d) % (3 * e.start[1])) continue;
    const group = events.slice(i, i + 3);
    if (!group.every(item => item.duration[0] === 1 && item.duration[1] === d)) continue;
    const tuplet = id();
    for (const item of group) item.tuplet = tuplet;
    i += 2;
  }
}

function writeVoice(
  line: GridNote[],
  bars: BarSpan[],
  measures: Measure[],
  program: number,
  id: () => string,
  warn: Warn,
  origins: MidiOrigins,
) {
  let index = 0;
  let dynamic = "mf";
  for (const [i, span] of bars.entries()) {
    let cursor = span.start;
    const events: MusicEvent[] = [];
    function rest(until: number) {
      if (until > cursor) {
        events.push({
          kind: "rest", hidden: measures[i]!.voices.length > 0, id: id(),
          start: fraction(cursor - span.start, units), duration: fraction(until - cursor, units),
        });
      }
      cursor = until;
    }
    while (index < line.length && line[index]!.start < span.end) {
      const note = line[index]!;
      const start = Math.max(note.start, span.start);
      const end = Math.min(note.end, span.end);
      rest(start);
      const marks: string[] = [];
      if (program !== note.program) {
        program = note.program;
        marks.push("program:" + program);
      }
      const [value, level] = dynamicSteps.reduce((best, entry) =>
        Math.abs(entry[0] - note.velocity) < Math.abs(best[0] - note.velocity) ? entry : best,
      );
      if (value !== note.velocity) warn("Intensidades MIDI aproximadas às dinâmicas de escrita.");
      if (level !== dynamic) {
        dynamic = level;
        marks.push(level);
      }
      if (note.end > span.end) marks.push("tie");
      const eventId = id();
      if (start === note.start) origins.set(eventId, note.before);
      events.push({
        kind: "note", id: eventId, midi: note.midi,
        start: fraction(start - span.start, units), duration: fraction(end - start, units),
        ...(note.extra.length ? { extra: [...note.extra] } : {}),
        ...(marks.length ? { marks } : {}),
      });
      cursor = end;
      if (note.end > span.end) break;
      index++;
    }
    rest(span.end);
    markTriplets(events, id);
    measures[i]!.voices.push({ id: id(), events });
  }
}

function measureNumber(bars: BarSpan[], position: number) {
  let lo = 0;
  let hi = bars.length;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (bars[mid]!.start <= position) lo = mid;
    else hi = mid;
  }
  return lo + 1;
}

/** Converte em memória para a prévia. A confirmação e a criação da obra pertencem à interface. */
export function readMidi(bytes: Uint8Array, grid: MidiGrid = 16, splitAt?: number): MidiPreview {
  if (splitAt !== undefined && (!Number.isInteger(splitAt) || splitAt < 1 || splitAt > 127)) {
    rejectMidi("altura de divisão das mãos fora de 1 a 127.");
  }
  if (!grids.includes(grid)) rejectMidi("grade de quantização inválida.");
  const warnings = new Set<string>();
  const losses = new Set<string>();
  const warn = (message: string) => {
    if (warnings.size < 128) warnings.add(message);
    else warnings.add("Há mais avisos. Confira as demais posições no MIDI original.");
  };
  const { format, ppq, tracks, notes, changes, end } = parseSmf(bytes, warn, message => losses.add(message));
  const alternatives = compareGrids(notes, ppq);
  let last = Math.round(end * grid / (4 * ppq)) * units / grid;
  let sourceRelease = 0;
  let gridRelease = 0;
  const adjusted = notes.map(line => line.map(note => {
    const position = snap(note, ppq, grid);
    sourceRelease = Math.max(sourceRelease, note.end);
    gridRelease = Math.max(gridRelease, position.end);
    last = Math.max(last, position.end);
    const extra: number[] = [];
    return { ...note, ...position, extra, before: [note] };
  }));
  // Uma pausa depois da última liberação pode mudar mesmo quando todas
  // as notas estão na grade. Comparar os dois intervalos sem arredondar.
  if ((end - sourceRelease) * units !== (last - gridRelease) * 4 * ppq) {
    warn("A quantização mudou a pausa final. Confira a duração após a última nota.");
  }
  const bars = barSpans(changes, ppq, last, warn);
  const source = emptyCounts();
  const parts: Project["score"]["parts"] = [];
  const instruments: Project["instruments"] = [];
  const changed = new Set<number>();
  const reviews: PartReview[] = [];
  const attacks = { source: 0, result: 0 };
  let serial = 0;
  const id = () => "midi-" + ++serial;
  let voiceBars = 0;
  let melodic = 1;
  for (const [index, track] of tracks.entries()) {
    for (const note of adjusted[index]!) {
      if (note.error) changed.add(measureNumber(bars, note.start));
    }
    for (const channel of track.channels) {
      const channelNotes = adjusted[index]!.filter(n => n.channel === channel);
      const percussion = channel === 10;
      const program = channelNotes[0]!.program;
      const split = splitAt !== undefined && !percussion &&
        channelNotes.some(n => n.midi < splitAt) && channelNotes.some(n => n.midi >= splitAt);
      const upper = splitLines(split ? channelNotes.filter(n => n.midi >= splitAt!) : channelNotes);
      const lower = split ? splitLines(channelNotes.filter(n => n.midi < splitAt!)) : [];
      const voices = upper.length + lower.length;
      source.notes += channelNotes.length;
      if (percussion) source.percussion += channelNotes.length;
      if (!percussion) {
        for (let i = 0; i < voices; i++) {
          if (melodic === 10) melodic++;
          if (melodic !== channel) warn("A exportação MIDI redistribui os canais melódicos por voz. Os originais constam na prévia.");
          if (melodic > 16) warn("Mais de 15 vozes melódicas. Separe as partes antes de exportar MIDI.");
          melodic++;
        }
      }
      voiceBars += voices * bars.length;
      if (voiceBars > 20000) rejectMidi("a conversão ultrapassa 20 mil compassos de voz.", 413);
      const partId = id();
      const instrumentId = id();
      const origins: MidiOrigins = new Map();
      function staff(lines: GridNote[][], bass = false) {
        const measures: Measure[] = bars.map((span, i) => {
          const m: Measure = { id: id(), meter: span.meter, voices: [] };
          const duration = span.end - span.start;
          if (duration < span.meter[0] * units / span.meter[1]) m.pickup = fraction(duration, units);
          if (i && bars[i - 1]!.bpm !== span.bpm) m.bpm = span.bpm;
          if (!i && percussion) m.clef = "percussion";
          if (!i && bass) m.clef = "bass";
          return m;
        });
        for (const line of lines) writeVoice(line, bars, measures, program, id, warn, origins);
        return measures;
      }
      const suffix = track.channels.length > 1 ? " · canal " + channel : "";
      const name = track.name.slice(0, 200 - suffix.length) + suffix;
      instruments.push({ id: instrumentId, name, writtenOffset: 0, program, percussion, sound: "synth",
        ...(split ? { grand: true } : {}) });
      const part = { id: partId, instrumentId, measures: staff(upper),
        ...(split ? { staves: [{ id: id(), measures: staff(lower, true) }] } : {}) };
      parts.push(part);
      track.parts.push({ partId, channel, program, ...(split ? { splitAt: splitAt! } : {}) });
      const input = notes[index]!.filter(n => n.channel === channel);
      const review = reviewMidiPart(part, name, percussion, ppq, input, origins,
        (n, d) => measureNumber(bars, n * units / d));
      reviews.push(review);
      attacks.source += review.attacks.source;
      attacks.result += review.attacks.result;
    }
  }
  if (changed.size) {
    const list = [...changed].sort((a, b) => a - b).slice(0, 24).join(", ");
    warn("Quantização alterou notas. Confira os compassos " + list + (changed.size > 24 ? "…" : "."));
  }
  warn("A escrita e as vozes são estimativas. Confira a cópia em som real.");
  if (splitAt !== undefined) warn(parts.some(p => p.staves) ?
    "Divisão estimada pela altura. Confira em especial os cruzamentos entre as mãos." :
    "Nenhum canal melódico tem notas dos dois lados do corte. Mantida uma pauta por canal.");
  const score = { id: crypto.randomUUID(), title: tracks[0]!.name, revision: 0, parts };
  const layouts = { view: "concert", bpm: bars[0]!.bpm, breaks: [parts[0]!.measures[0]!.id] };
  const project = parseProject({ score, instruments, layouts });
  source.parts = parts.length;
  source.measures = bars.length;
  const result = countProject(project);
  if (result.ties) warn("Notas através de barras foram divididas e ligadas, preservando os ataques.");
  return {
    project, format: "midi", version: format ? "1" : "0", ppq, grid, tracks, alternatives,
    ...(splitAt !== undefined ? { splitAt } : {}),
    report: { source, result, parts: reviews, attacks, losses: [...losses], warnings: [...warnings] },
  };
}
