import { expect, test } from "vitest";
import type { Project } from "../../../src/core/archive";
import type { PlaybackOptions } from "../../../src/core/play/plan";
import { reference } from "./sample";
import { renderPcm } from "../../../src/workers/audio/render";

async function pcm(p: Project, options: PlaybackOptions = {}) {
  return renderPcm(p, options);
}

test("I07: o PCM completo inclui seis partes e acrescenta 250 ms de liberação", async () => {
  const p = reference(1);
  const original = structuredClone(p);
  const mix = { p1: { solo: true, pan: -1 } };
  const full = pcm(p, { mix });
  await expect(full).resolves.toMatchObject({
    partIds: ["p0", "p1", "p2", "p3", "p4", "p5"],
    sampleRate: 44100, channels: 2, frames: 121275, musicSeconds: 2.5, seconds: 2.75,
  });
  const solo = pcm(p, { mix, scope: "current" });
  await expect(solo).resolves.toMatchObject({ partIds: ["p1"] });
  let peak = 0;
  let rightPeak = 0;
  let tailPeak = 0;
  let frames = 0;
  for (const block of (await solo).blocks()) {
    expect(block.left.length).toBe(block.right.length);
    expect(block.left.length).toBeLessThanOrEqual(1152);
    for (let i = 0; i < block.left.length; i++) {
      const value = Math.abs(block.left[i]!);
      peak = Math.max(peak, value);
      rightPeak = Math.max(rightPeak, Math.abs(block.right[i]!));
      if (frames >= 110250) tailPeak = Math.max(tailPeak, value);
      frames++;
    }
  }
  expect(frames).toBe(121275);
  expect(peak).toBeGreaterThan(1000);
  expect(peak).toBeLessThan(30000);
  expect(rightPeak).toBe(0);
  expect(tailPeak).toBeGreaterThan(100);
  expect(p).toEqual(original);
});

test("uma partitura longa demais falha antes de alocar o sinal", async () => {
  const p = reference(241);
  await expect(pcm(p)).rejects.toThrow(/10 minutos/);
});

test("a parte sem timbre bloqueia a saída completa mesmo com solo no ensaio", async () => {
  const p = reference(1);
  Object.assign(p.instruments[2]!, { sound: "none" });
  const mix = { p1: { solo: true } };
  await expect(pcm(p, { mix, scope: "current" })).resolves.toMatchObject({ partIds: ["p1"] });
  await expect(pcm(p, { mix })).rejects.toThrow(/Flauta/);
});

test("SM-59 o fluxo síncrono reutiliza dois buffers e conserva todas as amostras inclusive a cauda", () => {
  const signal = renderPcm(reference(1));
  const plain = signal.blocks();
  const borrowed = signal.blocks(true);
  let first: Int16Array | undefined;
  let previous: Int16Array | undefined;
  let count = 0;
  for (const owned of plain) {
    const step = borrowed.next();
    if (step.done) throw new Error("PCM incompleto");
    const frame = step.value;
    first ??= frame.left;
    expect(frame.left.buffer).toBe(first.buffer);
    expect(frame.right.buffer).not.toBe(first.buffer);
    expect(owned.left.buffer).not.toBe(previous?.buffer);
    previous = owned.left;
    for (const side of ["left","right"] as const) {
      expect(frame[side].length).toBe(owned[side].length);
      expect(frame[side].every((v, i) => v === owned[side][i])).toBe(true);
    }
    count += frame.left.length;
  }
  expect(borrowed.next().done).toBe(true);
  expect(count).toBe(signal.frames);
});
