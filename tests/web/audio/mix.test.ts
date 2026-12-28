import { afterEach, expect, test, vi } from "vitest";
import ensemble from "../../fixtures/ensemble.json";
import { parseProject, type Project } from "../../../src/core/archive";
import { play, renderAudio } from "../../../src/web/playback";
import { example, signs } from "../../core/play/sample";

type Options = {
  scope?: "full" | "current";
  mix?: Record<string, { mute?: boolean; solo?: boolean; volume?: number; pan?: number }>;
  light?: boolean;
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
