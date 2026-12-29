import { expect, test } from "vitest";
import type { Project } from "../../../src/core/archive";
import type { PlaybackOptions } from "../../../src/core/play/plan";
import { reference } from "./sample";
import { renderMp3 } from "../../../src/workers/audio/encode";

async function mp3(p: Project, options: PlaybackOptions = {}) {
  return renderMp3(p, options);
}

test("cada quadro MP3 é MPEG-1 camada III, 192 kbit/s, estéreo a 44,1 kHz", async () => {
  const encoded = mp3(reference(2));
  await expect(encoded).resolves.toBeInstanceOf(Uint8Array);
  const data = await encoded;
  let frames = 0;
  let offset = 0;
  while (offset < data.length) {
    expect(data[offset]).toBe(255);
    expect(data[offset + 1]! & 254).toBe(250);
    expect(data[offset + 2]! >> 4).toBe(11);
    expect((data[offset + 2]! >> 2) & 3).toBe(0);
    expect(data[offset + 3]! >> 6).not.toBe(3);
    const padding = (data[offset + 2]! >> 1) & 1;
    offset += Math.floor(144 * 192000 / 44100) + padding;
    frames++;
  }
  expect(offset).toBe(data.length);
  expect(Math.abs(frames * 1152 / 44100 - 5.25)).toBeLessThan(0.1);
}, 30000);

test("a entrega avisa se o ganho resulta em amostras digitais silenciosas", async () => {
  const mix = { p1: { solo: true, volume: 1e-12 } };
  await expect(mp3(reference(1), { mix, scope: "current" })).rejects.toThrow(/silên/i);
});
