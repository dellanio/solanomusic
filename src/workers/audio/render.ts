import type { Project } from "../../core/archive";
import { tailSeconds, type AudioNote, type PlaybackOptions } from "../../core/play/plan";
import { outputPlan, type Click } from "../../core/play/study";

export type PcmBlock = { left: Int16Array; right: Int16Array };
export type Pcm = {
  sampleRate: 44100;
  channels: 2;
  frames: number;
  seconds: number;
  musicSeconds: number;
  partIds: string[];
  // Com true, consumir as amostras antes do próximo passo do gerador.
  blocks: (reuse?: boolean) => Generator<PcmBlock>;
};

const rate = 44100;
const blockSize = 1152;
const tableSize = 4096;

// Timbres sintéticos de estudo, sem amostras externas. A soma dos pesos
// limita o pico de cada forma de onda a uma unidade.
function wave(weights: number[]) {
  const total = weights.reduce((sum, weight) => sum + Math.abs(weight), 0);
  return Float32Array.from({ length: tableSize }, (_, i) => {
    const angle = (i * 2 * Math.PI) / tableSize;
    return weights.reduce((sum, weight, n) => sum + weight * Math.sin((n + 1) * angle), 0) / total;
  });
}

const pure = wave([1]);
const keys = wave([1, 0.38, 0.13, 0.08]);
const strings = wave([1, 0.44, 0.24, 0.15, 0.08]);
const reed = wave([1, 0.08, 0.35, 0.04, 0.12]);
const brass = wave([1, 0.55, 0.26]);
const vocal = wave([1, 0.19, 0.07]);

function timbre(note: AudioNote, frequency: number) {
  if (note.percussion || frequency * 5 >= rate / 2) return pure;
  if (note.program < 40) return keys;
  if (note.program < 52) return strings;
  if (note.program < 56) return vocal;
  if (note.program < 64) return brass;
  if (note.program < 72) return reed;
  return pure;
}

function oscillator(note: AudioNote, musicSeconds: number) {
  const start = Math.round(note.start * rate);
  // Arredondar os dois instantes absolutos impede que duas meias amostras
  // estendam uma nota até o primeiro quadro de silêncio de outro bloco.
  const release = note.percussion ? Math.min(note.start + 0.14, note.end) : note.end;
  const body = Math.max(1, Math.round(release * rate) - start);
  const tail = !note.percussion && note.end === musicSeconds ? Math.round(tailSeconds * rate) : 0;
  const end = start + body + tail;
  const frequency = 440 * 2 ** ((note.midi - 69) / 12);
  const table = timbre(note, frequency);
  const step = (frequency * tableSize) / rate;
  const amplitude = (note.gain * note.velocity) / 127;
  const angle = ((note.pan + 1) * Math.PI) / 4;
  const gainL = amplitude * Math.cos(angle);
  const gainR = amplitude * Math.sin(angle);
  const attack = Math.max(1, Math.min(Math.floor(body / 4), note.percussion ? 50 : 397));
  const decay = Math.max(attack, body - Math.min(Math.floor(body / 3), 2646));
  const sustain = note.percussion ? 0.04 : table === keys ? 0.24 : 0.83;
  const decayRate = (1 - sustain) / Math.max(1, decay - attack);
  const releaseRate = sustain / Math.max(1, body + tail - decay);
  let phase = 0;
  let delta = note.percussion ? step * 3 : step;
  const fall = note.percussion ? (2 * step) / body : 0;

  function mix(offset: number, length: number, left: Float64Array, right: Float64Array) {
    const stop = Math.min(length, end - offset);
    for (let i = Math.max(0, start - offset); i < stop; i++) {
      const t = offset + i - start;
      const envelope = t < attack
        ? t / attack
        : t < decay
          ? 1 - (t - attack) * decayRate
          : sustain - (t - decay) * releaseRate;
      const sample = table[Math.floor(phase)]! * envelope;
      left[i] = left[i]! + sample * gainL;
      right[i] = right[i]! + sample * gainR;
      phase += delta;
      if (phase >= tableSize) phase -= tableSize;
      delta -= fall;
    }
  }
  return { start, end, mix };
}

// A batida é central, sem panorama, cauda nem identificação como parte.
function mixClick(beat: Click, offset: number, length: number, left: Float64Array, right: Float64Array) {
  const start = Math.round(beat.at * rate);
  const end = Math.round((beat.at + beat.duration) * rate);
  const frames = end - start;
  const attack = Math.min(0.002 * rate, frames / 2);
  const step = 2 * Math.PI * beat.hz / rate;
  for (let i = Math.max(0, start - offset); i < Math.min(length, end - offset); i++) {
    const t = offset + i - start;
    const envelope = t < attack ? t / attack : (frames - t) / (frames - attack);
    const value = beat.gain * envelope * Math.sin(step * t);
    left[i] = left[i]! + value;
    right[i] = right[i]! + value;
  }
  return end <= offset + length;
}

function sample(value: number) {
  if (!Number.isFinite(value) || Math.abs(value) >= 1) {
    throw new Error("O sinal de áudio saturou. Reduza o volume da mistura.");
  }
  return Math.round(value * 32767);
}

/** Fonte repetível. Só mantém os osciladores ativos e um bloco de mistura por canal. */
export function renderPcm(project: Project, options: PlaybackOptions = {}): Pcm {
  // O modo leve pode emprestar um som à prévia. O arquivo só usa os
  // perfis da obra ou um substituto escolhido na mistura atual.
  const plan = outputPlan(project, { ...options, light: false });
  if (plan.seconds > 600 || plan.notes.length > 20000) {
    throw new Error("Para exportar áudio, use até 10 minutos e 20 mil ataques por trecho.");
  }
  const work = plan.notes.reduce((n, note) => n + note.end - note.start, 0);
  if (work > 7200) throw new Error("A polifonia excede o limite de áudio. Exporte em trechos.");
  const seconds = plan.seconds + tailSeconds;
  const frames = Math.ceil(seconds * rate);

  function* blocks(reuse = false): Generator<PcmBlock> {
    const pair = reuse ? { left: new Int16Array(blockSize), right: new Int16Array(blockSize) } : null;
    const sumL = new Float64Array(blockSize);
    const sumR = new Float64Array(blockSize);
    const active: ReturnType<typeof oscillator>[] = [];
    const clicks = plan.clicks();
    let beat = clicks.next().value;
    let heardMusic = !beat;
    let next = 0;
    for (let offset = 0; offset < frames; offset += blockSize) {
      const length = Math.min(blockSize, frames - offset);
      // Compactar em ordem para preservar a soma e evitar um array por quadro.
      let retained = 0;
      for (const voice of active) if (voice.end > offset) active[retained++] = voice;
      active.length = retained;
      while (next < plan.notes.length && Math.round(plan.notes[next]!.start * rate) < offset + length) {
        active.push(oscillator(plan.notes[next++]!, plan.seconds));
      }
      sumL.fill(0);
      sumR.fill(0);
      for (const voice of active) voice.mix(offset, length, sumL, sumR);
      if (!heardMusic && active.length) {
        for (let i = 0; i < length; i++) {
          if (sample(sumL[i]!) || sample(sumR[i]!)) { heardMusic = true; break; }
        }
      }
      while (beat && Math.round(beat.at * rate) < offset + length) {
        if (!mixClick(beat, offset, length, sumL, sumR)) break;
        beat = clicks.next().value;
      }
      const left = pair?.left ?? new Int16Array(length);
      const right = pair?.right ?? new Int16Array(length);
      for (let i = 0; i < length; i++) {
        left[i] = sample(sumL[i]!);
        right[i] = sample(sumR[i]!);
      }
      yield pair && length < blockSize
        ? { left: left.subarray(0, length), right: right.subarray(0, length) }
        : pair ?? { left, right };
    }
    if (!heardMusic) throw new Error("A música ficou em silêncio. Confira os volumes das partes.");
  }
  return {
    sampleRate: rate, channels: 2, frames, seconds, musicSeconds: plan.seconds,
    partIds: [...new Set(plan.notes.map(note => note.partId))], blocks,
  };
}
