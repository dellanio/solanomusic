import { expect, test } from "vitest";
import { midiBytes } from "../../../src/core/play/midi";
import type { PlaybackOptions } from "../../../src/core/play/plan";
import { prepareStudy } from "../../../src/core/play/study";
import { renderPcm, type Pcm } from "../../../src/workers/audio/render";
import { freezeExport, renderArtifact } from "../../../src/workers/export/artifact";
import { reference } from "./sample";
import { staggered } from "./stagger";

const rate = 44100;
function channels(pcm: Pcm) {
  const left = new Int16Array(pcm.frames);
  const right = new Int16Array(pcm.frames);
  let next = 0;
  for (const block of pcm.blocks()) {
    left.set(block.left, next);
    right.set(block.right, next);
    next += block.left.length;
  }
  expect(next).toBe(pcm.frames);
  return [left, right] as const;
}

function peak(samples: Int16Array, from: number, to: number) {
  let max = 0;
  for (let i = Math.round(from * rate); i < Math.round(to * rate); i++)
    max = Math.max(max, Math.abs(samples[i]!));
  return max;
}

const clicks = (countIn = false, metronome = false) => ({ linear: false, mp3Clicks: { countIn, metronome } });

test("o guia, a velocidade e os cliques de estudo não acompanham o MP3 ou MIDI", () => {
  const p = staggered();
  const study = { linear: false, speed: 25, guide: true, metronome: true, countIn: true, loop: true };
  expect(prepareStudy(p, study).notes.filter(n => n.partId === "#guia")).toHaveLength(3);
  const [plain] = channels(renderPcm(p));
  for (const options of [study, clicks(), { ...study, mp3Clicks: { countIn: true } }]) {
    const [audio] = channels(renderPcm(p, options));
    const from = "mp3Clicks" in options && options.mp3Clicks.countIn ? 2 * rate : 0;
    expect(audio.length).toBe(plain.length + from);
    expect(audio.subarray(from).every((v, i) => v === plain[i])).toBe(true);
    expect(midiBytes(p, options)).toEqual(midiBytes(p));
  }
});

test("a contagem acrescenta um compasso cheio ao trecho e respeita a anacruse e os acentos de 6/8", () => {
  const p = reference(2);
  for (const part of p.score.parts) {
    const m = part.measures[1]!;
    m.bpm = 120;
    m.meter = [6,8];
    m.pickup = [1,8];
    m.voices[0]!.events[0]!.duration = [1,8];
  }
  const range = { startMeasure: 1, endMeasure: 1 };
  const raw = renderPcm(p, range);
  const pcm = renderPcm(p, { ...range, ...clicks(true) });
  expect(raw.seconds).toBe(0.5);
  expect(pcm.seconds).toBe(2);
  expect(pcm.frames).toBe(88200);
  expect(pcm.partIds).toEqual(raw.partIds);
  const [left, right] = channels(pcm);
  const [plain] = channels(raw);
  for (const samples of [left, right]) {
    expect(peak(samples, 0, 0.035)).toBeGreaterThan(peak(samples, 0.75, 0.785));
    expect(peak(samples, 0.75, 0.785)).toBeGreaterThan(300);
    expect(peak(samples, 0.035, 0.75)).toBe(0);
    expect(peak(samples, 0.785, 1.5)).toBe(0);
    expect(peak(samples, 1.85, 1.98)).toBeGreaterThan(0);
  }
  expect(left.subarray(rate * 1.5).every((v, i) => v === plain[i])).toBe(true);
});

test("o metrônomo marca 2+2+3 em 7/8 e acompanha a mudança de andamento sem contagem", () => {
  const p = reference(2);
  for (const part of p.score.parts) {
    for (const [i, bar] of part.measures.entries()) {
      bar.meter = [7,8];
      bar.groups = [2,2,3];
      bar.bpm = i ? 60 : 120;
      bar.voices[0]!.events[0]!.duration = [7,8];
    }
  }
  const pcm = renderPcm(p, clicks(false, true));
  expect(pcm.seconds).toBe(5.5);
  const [plain] = channels(renderPcm(p));
  const [withBeat] = channels(pcm);
  const changed = Int16Array.from(withBeat, (v, i) => v - plain[i]!);
  let start = 0;
  for (const at of [0, 0.5, 1, 1.75, 2.75, 3.75]) {
    expect(peak(changed, start, at)).toBe(0);
    expect(peak(changed, at, at + 0.035)).toBeGreaterThan(300);
    start = at + 0.035;
  }
  expect(peak(changed, start, pcm.seconds)).toBe(0);
});

test("a contagem ocorre uma vez e os cliques curtos preservam cada amostra entre blocos", () => {
  const p = reference(2);
  for (const part of p.score.parts) {
    const first = part.measures[0]!;
    first.meter = [1,32];
    first.bpm = 300;
    first.voices[0]!.events[0]!.duration = [1,32];
    part.measures[1]!.bpm = 120;
  }
  p.layouts.breaks = p.score.parts[0]!.measures.map(m => m.id);
  const pcm = renderPcm(p, clicks(true, true));
  expect(pcm.seconds).toBeCloseTo(3.3, 8);
  for (const samples of channels(pcm)) {
    expect(peak(samples, 0, 0.025)).toBeGreaterThan(300);
    expect(peak(samples, 0.025, 0.05)).toBeGreaterThan(300);
    expect(peak(samples, 0.05, 1.05)).toBe(0);
    expect(peak(samples, 1.05, 1.1)).toBeGreaterThan(300);
  }
});

test("cliques não mascaram uma mistura abaixo da resolução do PCM", () => {
  const p = reference(1);
  const options: PlaybackOptions = { scope: "current", mix: { p0: { solo: true, volume: 1e-9 } } };
  expect(() => channels(renderPcm(p, { ...options, ...clicks(true, true) }))).toThrow(/silêncio/i);
});

test("a contagem faz parte dos dez minutos permitidos para exportação", () => {
  const p = reference(1);
  p.layouts.bpm = 20;
  const bar = p.score.parts[0]!.measures[0]!;
  p.score.parts.length = 1;
  // 306 s de música e mais 306 s se houver contagem.
  bar.meter = [102,4];
  bar.voices[0]!.events[0]!.duration = [102,4];
  expect(renderPcm(p).musicSeconds).toBeCloseTo(306, 8);
  expect(() => renderPcm(p, clicks(true))).toThrow(/10 minutos/);
});

test("o pedido conserva a escolha até a codificação do MP3 e sinaliza os dois cliques", async () => {
  const p = staggered();
  const options = { format: "mp3" as const, allowSubstitutes: true, ...clicks(true, true) };
  const frozen = freezeExport(p, options);
  options.mp3Clicks.countIn = false;
  const file = await renderArtifact(frozen);
  expect(file.mime).toBe("audio/mpeg");
  expect(Math.abs(file.bytes.length / 24000 - 4.25)).toBeLessThan(0.1);
  expect(file.warnings.join(" ")).toMatch(/contagem.*metrônomo/i);
}, 30000);
