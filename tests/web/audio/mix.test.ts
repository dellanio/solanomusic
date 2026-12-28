import { afterEach, expect, test, vi } from "vitest";
import ensemble from "../../fixtures/ensemble.json";
import { parseProject, type Project } from "../../../src/core/archive";
import { play, renderAudio } from "../../../src/web/playback";
import { example, signs } from "../../core/play/sample";

type Options = {
  scope?: "full" | "current";
  mix?: Record<string, { mute?: boolean; solo?: boolean; volume?: number; pan?: number }>;
  light?: boolean;
  mp3Clicks?: { countIn?: boolean; metronome?: boolean };
};

// Captura o que foi enviado à saída Web Audio em Node, sem dispositivo de som.
class Output {
  destination = {};
  state = "running";
  currentTime = 0;
  starts: number[] = [];
  pans: number[] = [];
  constructor(public channels: number, public frames: number, public rate: number) {}
  createOscillator() {
    return {
      frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
      connect: (next: unknown) => next,
      start: (time: number) => this.starts.push(time),
      stop() {},
    };
  }
  createGain() {
    return {
      gain: { setValueAtTime() {}, linearRampToValueAtTime() {} },
      connect: (next: unknown) => next,
    };
  }
  createStereoPanner() {
    return { pan: { setValueAtTime: (value: number) => this.pans.push(value) }, connect() {} };
  }
  async startRendering() {
    return this;
  }
}

async function output(p: Project, options: Options) {
  vi.stubGlobal("OfflineAudioContext", Output);
  const render: (project: Project, options: Options) => Promise<AudioBuffer> = renderAudio;
  return (await render(p, options)) as unknown as Output;
}

afterEach(() => { vi.unstubAllGlobals(); });

test("I07: mistura completa conserva as seis partes e a atual isola o sax com panorama", async () => {
  const p = parseProject(ensemble);
  const mix = { p1: { solo: true, pan: -0.6 }, p3: { mute: true } };
  const full = await output(p, { mix });
  const solo = await output(p, { mix, scope: "current" });
  expect(full.starts).toHaveLength(6);
  expect(solo.starts).toHaveLength(1);
  expect(solo.pans).toContain(-0.6);
});

test("mudo e volume zero prevalecem sobre solo e evitam exportação silenciosa", async () => {
  const p = parseProject(ensemble);
  const mix = { p1: { solo: true, mute: true }, p4: { solo: true, volume: 0 } };
  await expect(output(p, { mix, scope: "current" })).rejects.toThrow(/mix|silên|mudo/i);
});

test("I10: sinaliza a parte sem timbre antes de ouvir ou entregar o arquivo", async () => {
  const p = parseProject(ensemble);
  Object.assign(p.instruments[2]!, { sound: "none" });
  vi.stubGlobal("AudioContext", Output);
  vi.stubGlobal("window", { setInterval: () => 1, clearInterval() {} });
  expect(() => play(p, 1, () => {})).toThrow(/Flauta/);
  await expect(output(p, {})).rejects.toThrow(/Flauta/);
});

test("I10: o substituto leve funciona sem rede e preserva a decisão de exportação", async () => {
  const p = parseProject(ensemble);
  Object.assign(p.instruments[2]!, { sound: "none" });
  const original = structuredClone(p);
  vi.stubGlobal("fetch", () => { throw new Error("Offline"); });
  const preview = await output(p, { light: true, scope: "current" });
  expect(preview.starts).toHaveLength(6);
  expect(p).toEqual(original);
  await expect(output(p, {})).rejects.toThrow(/Flauta/);
  const muted = await output(p, { scope: "current", mix: { p2: { mute: true } } });
  expect(muted.starts).toHaveLength(5);
});

test("a prévia offline do arquivo conserva a contagem explícita e a cauda", async () => {
  const p = parseProject(ensemble);
  p.layouts.bpm = 120;
  const result = await output(p, { mp3Clicks: { countIn: true, metronome: true } });
  expect(result.frames).toBe(4.25 * 44100);
  expect(result.starts.sort((a, b) => a - b)).toEqual([
    0, 0.5, 1, 1.5, ...Array(6).fill(2), 2, 2.5, 3, 3.5,
  ]);
});

test("a síntese segue a pulsação local inclusive depois de uma ligadura, com cauda e estéreo", async () => {
  const { p, measures: m } = example(3);
  p.layouts.bpm = 120;
  Object.assign(m[1]!, { bpm: 60 });
  Object.assign(m[1]!.voices[0]!.events[0]!, { midi: 60 });
  signs(m[0]!, "tie");
  const result = await output(p, {});
  expect(result.starts).toEqual([0, 6]);
  expect(result.channels).toBe(2);
  expect(result.rate).toBe(44100);
  expect(result.frames).toBe(452025); // 2 + 4 + 4 s de música e 250 ms de cauda
});

function rehearsal(startup: number) {
  const p = parseProject(ensemble);
  p.layouts.bpm = 96;
  for (const part of p.score.parts) {
    const events = part.measures[0]!.voices[0]!.events;
    const first = events[0]!;
    first.duration = [1, 8];
    events.push(
      { ...first, id: first.id + "-2", start: [1, 8] },
      { kind: "rest", id: first.id + "-r", start: [1, 4], duration: [1, 4], hidden: false },
      { ...first, id: first.id + "-3", start: [1, 2], duration: [1, 2] },
    );
  }

  const device = Object.assign(new Output(2, 0, 44100), { async close() {} });
  let tick: () => void = () => {};
  const cursors: (string | null)[] = [];
  vi.stubGlobal("AudioContext", function () { return device; });
  vi.stubGlobal("window", {
    setInterval(update: () => void) {
      tick = update;
      device.currentTime = startup;
      return 1;
    },
    clearInterval() {},
  });
  const stop = play(p, 1, id => cursors.push(id), 0, { light: true });
  return { device, cursors, stop, advance(seconds: number) { device.currentTime = seconds; tick(); } };
}

test("modo leve prepara o primeiro acorde mesmo com avanço inicial de 25 blocos de áudio", () => {
  const { device, cursors, stop } = rehearsal(25 * 128 / 44100);
  expect(device.starts[0]!).toBeGreaterThan(device.currentTime);
  expect(cursors).toEqual([]);
  stop();
});

test("modo leve cobre uma pausa do temporizador sem adiantar cursores nem carregar toda a obra", () => {
  const { device, cursors, stop, advance } = rehearsal(0);
  const queued = device.starts.length;
  advance(0.49);
  expect(device.starts).toHaveLength(12);
  expect(queued).toBe(12);
  expect(device.starts[6]! - device.starts[0]!).toBe(0.3125);
  expect(cursors).toEqual(["n0", "n0-2"]);
  stop();
  stop();
  expect(cursors).toEqual(["n0", "n0-2", null]);
});
