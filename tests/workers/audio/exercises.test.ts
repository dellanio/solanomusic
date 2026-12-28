import { expect, test } from "vitest";
import { renderMp3 } from "../../../src/workers/audio/encode";
import { renderPcm } from "../../../src/workers/audio/render";
import { reference } from "./sample";

test("SM-20 · o áudio da sequência reserva 44.100 amostras silenciosas sem cauda entre exercícios", () => {
  const p = reference(2);
  p.layouts.breaks = p.score.parts[0]!.measures.map(m => m.id);
  const whole = renderPcm(p);
  expect(whole.musicSeconds).toBe(6);
  expect(whole.seconds).toBe(6.25);
  const first = 2.5 * 44100;
  const second = first + 44100;
  let position = 0;
  let silent = 0;
  let before = 0;
  let after = 0;
  for (const { left, right } of whole.blocks()) {
    for (let i = 0; i < left.length; i++, position++) {
      const value = Math.max(Math.abs(left[i]!), Math.abs(right[i]!));
      if (position < first) before = Math.max(before, value);
      else if (position >= second) after = Math.max(after, value);
      else if (!value) silent++;
    }
  }
  expect(before).toBeGreaterThan(1000);
  expect(after).toBeGreaterThan(1000);
  expect(silent).toBe(44100);
  const alone = { startMeasure: 1, endMeasure: 1 };
  expect(renderPcm(p, alone).seconds).toBe(2.75);
  const mp3 = renderMp3(p);
  const one = renderMp3(p, alone);
  // As duas saídas incluem o mesmo atraso e os mesmos 250 ms de liberação.
  // A diferença, arredondada aos quadros MPEG, inclui a pausa de um segundo.
  const difference = (mp3.length - one.length) * 8 / 192000;
  expect(Math.abs(difference - 3.5)).toBeLessThan(1152 / 44100 + 0.001);
}, 30000);
