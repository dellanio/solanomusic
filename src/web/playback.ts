import type { Project } from "../core/archive";
import type { Measure, MusicEvent } from "../core/model";
import { collectAttacks } from "../core/ties";
import { sum, type Fraction } from "../core/time";

const ppq = 960;
const programs = new Map(
  Object.entries({
    piano: 0,
    guitar: 24,
    violin: 40,
    cello: 42,
    bass: 43,
    voice: 52,
    vocal: 52,
    trumpet: 56,
    alto: 65,
    tenor: 66,
    clarinet: 71,
    flute: 73,
  }),
);
const levels = new Map(
  Object.entries({
    pppp: 16,
    ppp: 25,
    pp: 36,
    p: 47,
    mp: 59,
    mf: 77,
    f: 91,
    ff: 105,
    fff: 116,
    ffff: 126,
  }),
);

type Tone = { id: string; midi: number; start: number; end: number; velocity: number; instrument: string };
type Track = { instrument: string; name: string; voices: Tone[][]; ticks: number };
type MeterChange = { at: number; meter: Fraction };

function tick(value: Fraction) {
  return Math.round((value[0] * 4 * ppq) / value[1]);
}

// Uma segunda passagem por ritornelo simples. Saltos textuais não alteram a rota.
function route(measures: Measure[], start: number) {
  const result: Measure[] = [];
  let repeat = start;
  for (let i = start; i < measures.length; i++) {
    const measure = measures[i]!;
    if (measure.bar === "repeatStart") repeat = i;
    result.push(measure);
    if (measure.bar === "repeatEnd" || measure.bar === "repeatBoth") {
      for (let j = repeat; j <= i; j++) result.push(measures[j]!);
      repeat = i + 1;
    }
  }
  return result;
}

function phrase(events: MusicEvent[], instrument: string): Tone[] {
  let velocity = 77;
  const expression = new Map<string, { level: number; gate: number }>();
  for (const event of events) {
    const marks = event.marks ?? [];
    for (const mark of marks) velocity = levels.get(mark) ?? velocity;
    const accent = marks.includes("accent") || marks.includes("marcato") ? 17 : 0;
    const level = marks.includes("sfz")
      ? 121
      : marks.includes("fp")
        ? 100
        : Math.min(127, velocity + accent);
    const gate = marks.includes("staccatissimo")
      ? 0.25
      : marks.includes("staccato")
        ? 0.5
        : marks.includes("portato")
          ? 0.8
          : 1;
    expression.set(event.id, { level, gate });
  }
  return collectAttacks(events).map((attack) => {
    const { level, gate } = expression.get(attack.id)!;
    const start = tick(attack.start);
    // Arredondar limites absolutos. A duração de uma nota não desloca as seguintes.
    const limit = tick(sum([attack.start, attack.duration]));
    const end = start + Math.max(1, Math.round((limit - start) * gate));
    return { id: attack.id, midi: attack.midi, start, end, velocity: level, instrument };
  });
}

function timeline(p: Project, start = 0) {
  if (!Number.isInteger(start) || start < 0 || start >= p.score.parts[0]!.measures.length) {
    throw new RangeError("Escolha um compasso válido para começar.");
  }
  const meters: MeterChange[] = [];
  const tracks: Track[] = p.score.parts.map((part, index) => {
    const instrument = part.instrumentId;
    const name = p.instruments.find((i) => i.id === instrument)!.name;
    const measures = route(part.measures, start);
    let offset: Fraction = [0, 1];
    let count = 0;
    for (const m of measures) {
      const prev = meters.at(-1)?.meter;
      if (!index && (!prev || prev[0] !== m.meter[0] || prev[1] !== m.meter[1])) {
        meters.push({ at: tick(offset), meter: m.meter });
      }
      count = Math.max(count, m.voices.length);
      offset = sum([offset, m.pickup ?? m.meter]);
    }
    const voices = Array.from({ length: count }, (_, ordinal) => {
      const events = measures.flatMap(
        (m): MusicEvent[] =>
          m.voices[ordinal]?.events ?? [
            {
              id: m.id,
              kind: "rest",
              hidden: true,
              start: [0, 1],
              duration: m.pickup ?? m.meter,
            },
          ],
      );
      return phrase(events, instrument);
    }).filter((voice) => voice.length > 0);
    return { instrument, name, voices, ticks: tick(offset) };
  });
  const ticks = tracks.reduce((max, tr) => Math.max(max, tr.ticks), 0);
  return { tracks, meters, ticks, bpm: p.layouts.bpm ?? 96 };
}

type MidiEvent = { at: number; data: number[] };

function vlq(value: number): number[] {
  if (!Number.isSafeInteger(value) || value < 0 || value > 0x0fffffff) {
    throw new RangeError("Intervalo fora dos limites MIDI.");
  }
  const bytes = [value & 127];
  while ((value >>= 7)) bytes.unshift(128 | (value & 127));
  return bytes;
}

function trackChunk(events: MidiEvent[], end: number): number[] {
  // Em caso de rearticulação, liberar a tecla antes do próximo ataque.
  events.sort((a, b) => a.at - b.at || (a.data[0]! >> 4 === 8 ? -1 : 0) - (b.data[0]! >> 4 === 8 ? -1 : 0));
  const body: number[] = [];
  let last = 0;
  for (const e of events) {
    body.push(...vlq(e.at - last));
    for (const b of e.data) body.push(b);
    last = e.at;
  }
  body.push(...vlq(Math.max(0, end - last)), 255, 47, 0);
  const n = body.length;
  return [77, 84, 114, 107, n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].concat(body);
}

function label(name: string): MidiEvent {
  const bytes = new TextEncoder().encode(name);
  return { at: 0, data: [255, 3, ...vlq(bytes.length), ...bytes] };
}

/** Standard MIDI File, formato 1. Intervalos em semínimas de 960 pulsos. */
export function midiBytes(p: Project): Uint8Array<ArrayBuffer> {
  const { tracks, bpm, ticks, meters } = timeline(p);
  const count = tracks.length + 1;
  const bytes = [77, 84, 104, 100, 0, 0, 0, 6, 0, 1, count >> 8, count & 255, ppq >> 8, ppq & 255];
  const us = Math.round(60_000_000 / bpm);
  const conductor = [
    label(p.score.title),
    { at: 0, data: [255, 81, 3, us >> 16, (us >> 8) & 255, us & 255] },
  ];
  for (const {
    at,
    meter: [n, d],
  } of meters) {
    const exponent = Math.log2(d);
    if (!Number.isInteger(exponent) || n > 255)
      throw new Error("Fórmula de compasso incompatível com MIDI.");
    conductor.push({ at, data: [255, 88, 4, n, exponent, 24, 8] });
  }
  for (const b of trackChunk(conductor, ticks)) bytes.push(b);
  let next = 0;
  for (const track of tracks) {
    const events = [label(track.name)];
    for (const voice of track.voices) {
      if (next === 9) next++;
      const channel = track.instrument === "kit" ? 9 : next++;
      if (channel > 15)
        throw new Error("O arquivo excede os 15 canais melódicos. Separe as partes em grupos.");
      if (channel !== 9) events.push({ at: 0, data: [192 + channel, programs.get(track.instrument) ?? 0] });
      for (const note of voice) {
        events.push({ at: note.start, data: [144 + channel, note.midi, note.velocity] });
        events.push({ at: note.end, data: [128 + channel, note.midi, 0] });
      }
    }
    for (const b of trackChunk(events, track.ticks)) bytes.push(b);
  }
  return Uint8Array.from(bytes);
}

function audioPlan(p: Project, start: number) {
  const { tracks, bpm, ticks } = timeline(p, start);
  const second = 60 / (bpm * ppq);
  const notes = tracks.flatMap((t) => t.voices.flat()).sort((a, b) => a.start - b.start);
  if (!notes.length) throw new Error("Insira uma nota para ouvir o trecho.");
  const edges = notes.flatMap((n) => [[n.start, 1] as const, [n.end, -1] as const]);
  let count = 0,
    peak = 0;
  for (const [, delta] of edges.sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
    count += delta;
    peak = Math.max(peak, count);
  }
  return { notes, second, seconds: ticks * second, gain: Math.min(0.3, 0.92 / peak) };
}

function synth(ctx: BaseAudioContext, note: Tone, time: number, duration: number, gain: number) {
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  const frequency = 440 * 2 ** ((note.midi - 69) / 12);
  const peak = (gain * note.velocity) / 127;
  const length = note.instrument === "kit" ? Math.min(duration, 0.14) : duration;
  osc.type = ["flute", "voice", "vocal", "kit"].includes(note.instrument) ? "sine" : "triangle";
  if (note.instrument === "kit") {
    osc.frequency.setValueAtTime(3 * frequency, time);
    osc.frequency.exponentialRampToValueAtTime(frequency, time + length);
  } else {
    osc.frequency.setValueAtTime(frequency, time);
  }
  const attack = Math.min(length / 4, 0.009);
  const release = Math.min(length / 3, 0.06);
  const sustain = ["piano", "guitar", "kit"].includes(note.instrument) ? 0.24 : 0.83;
  amp.gain.setValueAtTime(0, time);
  amp.gain.linearRampToValueAtTime(peak, time + attack);
  amp.gain.linearRampToValueAtTime(peak * sustain, time + length - release);
  amp.gain.linearRampToValueAtTime(0, time + length);
  osc.connect(amp).connect(ctx.destination);
  osc.start(time);
  osc.stop(time + length);
}

/** Agenda apenas a janela seguinte para que interromper não deixe notas pendentes. */
export function play(
  p: Project,
  volume: number,
  onNote: (id: string | null) => void,
  startMeasure = 0,
): () => void {
  const { notes, second, seconds, gain } = audioPlan(p, startMeasure);
  const context = new AudioContext();
  const origin = context.currentTime + 0.06;
  const level = Math.min(1, Math.max(0, volume)) * gain;
  let scheduled = 0,
    cursor = 0,
    stopped = false;
  function stop() {
    if (stopped) return;
    stopped = true;
    window.clearInterval(timer);
    void context.close();
    onNote(null);
  }
  function update() {
    const elapsed = context.currentTime - origin;
    if (elapsed >= seconds) return stop();
    while (scheduled < notes.length && notes[scheduled]!.start * second <= elapsed + 0.18) {
      const note = notes[scheduled++]!;
      synth(context, note, origin + note.start * second, (note.end - note.start) * second, level);
    }
    while (cursor < notes.length && notes[cursor]!.start * second <= elapsed) {
      const note = notes[cursor++]!;
      if (note.start !== notes[cursor - 2]?.start) onNote(note.id);
    }
  }
  const timer = window.setInterval(update, 30);
  if (context.state === "suspended") void context.resume().catch(stop);
  update();
  return stop;
}

export async function renderAudio(p: Project): Promise<AudioBuffer> {
  const { notes, second, seconds, gain } = audioPlan(p, 0);
  if (seconds > 600 || notes.length > 20000) {
    throw new Error("Para exportar áudio local, use até 10 minutos e 20 mil ataques por trecho.");
  }
  const rate = 44100;
  const context = new OfflineAudioContext(1, Math.ceil(seconds * rate), rate);
  for (const note of notes) {
    synth(context, note, note.start * second, (note.end - note.start) * second, gain);
  }
  return context.startRendering();
}
