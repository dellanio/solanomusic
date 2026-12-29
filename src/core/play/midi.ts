import type { Project } from "../archive";
import { compare } from "../time";
import { resolveMix, soundProfile, type PlaybackOptions } from "./mix";
import { playbackRoute, staffMeasures } from "./route";
import { ppq, timeline } from "./timeline";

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

type MidiOptions = Pick<PlaybackOptions, "linear" | "parts" | "startMeasure" | "endMeasure">;

// A pausa ocupa duas semínimas no arquivo. Sinalizar esse 2/4 apenas no
// condutor mantém o ataque do próximo exercício no início da barra. Após
// uma anacruse, reafirmar a fórmula mesmo que ela não tenha mudado.
function midiMeters(time: ReturnType<typeof timeline>) {
  const { meters, bars, gaps } = time;
  const changes = new Map(meters.map(change => [change.at, change]));
  let active = meters[0]!;
  let afterPickup = false;
  for (const bar of bars) {
    active = changes.get(bar.at) ?? active;
    if (bar.localTick === 0 || afterPickup) changes.set(bar.at, { ...active, at: bar.at });
    afterPickup = compare(bar.duration, bar.meter) < 0;
  }
  for (const { at } of gaps) changes.set(at, { at, meter: [2, 4], clocks: 24 });
  return changes.values();
}

type Sequence = ReturnType<typeof timeline>;
const limit = 15;
const overflow = "O arquivo excede os 15 canais melódicos. Escolha conjuntos MIDI em ZIP ou selecione menos partes.";

/** Contagem zero indica percussão (canal 10) ou pista sem ataques.
 * Mantém a ordem da grade e só corta uma parte se ela sozinha excede o limite. */
function arrange(widths: number[]) {
  type Slice = { index: number; from: number; to?: number };
  const groups: Slice[][] = [[]];
  let used = 0;
  for (const [index, width] of widths.entries()) {
    let from = 0;
    do {
      if (used && used + width - from > limit) {
        groups.push([]);
        used = 0;
      }
      const count = Math.min(limit, width - from);
      const to = from + count;
      groups.at(-1)!.push(to === width ? { index, from } : { index, from, to });
      used += count;
      from = to;
    } while (from < width);
  }
  const channels = widths.reduce((n, width) => n + width, 0);
  const split = widths.some(width => width > limit);
  const warning = groups.length > 1
    ? channels + " vozes melódicas excedem os 15 canais disponíveis. " + groups.length +
      " arquivos MIDI sincronizados em ZIP, com o canal 10 reservado à percussão." +
      (split ? " Há parte dividida entre arquivos por exceder 15 vozes." : "")
    : "";
  return { groups, warning };
}

/** A prévia conta as mesmas vozes com ataques do arquivo, sem alocar eventos MIDI.
 * Repetições não multiplicam o número de canais e vozes só com pausas não ocupam um. */
export function midiNotice(p: Project, options: MidiOptions = {}, route: readonly { index: number }[] =
  playbackRoute(p, options.startMeasure ?? 0, Boolean(options.linear), options.endMeasure)) {
  const bars = new Set(route.map(item => item.index));
  const widths = resolveMix(p, {}, "full", options.parts).map(strip => {
    if (soundProfile(p, strip.instrument).percussion) return 0;
    const part = p.score.parts.find(item => item.id === strip.partId)!;
    let width = 0;
    for (const staff of staffMeasures(part)) {
      const active = new Set<number>();
      for (const i of bars) {
        for (const [v, voice] of staff[i]!.voices.entries())
          if (!active.has(v) && voice.events.some(e => e.kind === "note")) active.add(v);
      }
      width += active.size;
    }
    return width;
  });
  return arrange(widths).warning;
}

/** Todos os grupos usam o mesmo relógio, inclusive sinais escritos em partes omitidas. */
export function midiFiles(p: Project, options: MidiOptions = {}, allowGroups = false) {
  const mix = resolveMix(p, {}, "full", options.parts);
  const time = timeline(p, options.startMeasure, options.linear, mix, options.endMeasure);
  const { groups, warning } = arrange(time.tracks.map(t => t.percussion ? 0 : t.voices.length));
  if (groups.length > 1 && !allowGroups) throw new Error(overflow);
  const files = groups.map(group => {
    const tracks = group.map(({ index, from, to }) => {
      const track = time.tracks[index]!;
      return from === 0 && to === undefined ? track : { ...track, voices: track.voices.slice(from, to) };
    });
    return encode(p.score.title, time, tracks);
  });
  return { files, warning };
}

/** A API tradicional devolve sempre um SMF tipo 1 ou explica o limite. */
export function midiBytes(p: Project, options: MidiOptions = {}): Uint8Array<ArrayBuffer> {
  return midiFiles(p, options).files[0]!;
}

function encode(title: string, time: Sequence, tracks: Sequence["tracks"]) {
  const { tempos, ticks } = time;
  const count = tracks.length + 1;
  const bytes = [77, 84, 104, 100, 0, 0, 0, 6, 0, 1, count >> 8, count & 255, ppq >> 8, ppq & 255];
  const conductor = [label(title)];
  for (const { at, bpm } of tempos) {
    const us = Math.round(60_000_000 / bpm);
    conductor.push({ at, data: [255, 81, 3, us >> 16, (us >> 8) & 255, us & 255] });
  }
  for (const { at, meter: [n, d], clocks } of midiMeters(time)) {
    const exponent = Math.log2(d);
    if (!Number.isInteger(exponent) || n > 255)
      throw new Error("Fórmula de compasso incompatível com MIDI.");
    conductor.push({ at, data: [255, 88, 4, n, exponent, clocks, 8] });
  }
  for (const b of trackChunk(conductor, ticks)) bytes.push(b);
  let next = 0;
  for (const track of tracks) {
    const events = [label(track.name)];
    for (const voice of track.voices) {
      if (next === 9) next++;
      const channel = track.percussion ? 9 : next++;
      if (channel > 15) throw new Error(overflow);
      let program = voice[0]!.start === 0 ? voice[0]!.program : track.program;
      if (!track.percussion) events.push({ at: 0, data: [192 + channel, program] });
      for (const note of voice) {
        if (!track.percussion && program !== note.program) {
          program = note.program;
          events.push({ at: note.start, data: [192 + channel, program] });
        }
        events.push({ at: note.start, data: [144 + channel, note.midi, note.velocity] });
        events.push({ at: note.end, data: [128 + channel, note.midi, 0] });
      }
    }
    for (const b of trackChunk(events, ticks)) bytes.push(b);
  }
  return Uint8Array.from(bytes);
}
