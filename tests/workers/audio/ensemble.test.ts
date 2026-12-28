import { expect, test } from "vitest";
import { renderPcm, type Pcm } from "../../../src/workers/audio/render";
import { freezeExport, renderArtifact } from "../../../src/workers/export/artifact";
import { staggered } from "./stagger";

function peaks(pcm: Pcm) {
  const slots = Array<number>(9).fill(0);
  let frame = 0;
  for (const block of pcm.blocks()) {
    for (let i = 0; i < block.left.length; i++, frame++) {
      const slot = Math.floor(frame / 11025);
      slots[slot] = Math.max(slots[slot]!, Math.abs(block.left[i]!), Math.abs(block.right[i]!));
    }
  }
  expect(frame).toBe(9 * 11025);
  return slots;
}

test("I07 · a onda da grade tem seis ataques e a do solo só o do sax", () => {
  const p = staggered();
  const mix = { p1: { solo: true, pan: -1 }, p3: { mute: true }, p4: { volume: 0 } };
  const full = peaks(renderPcm(p, { mix }));
  const current = peaks(renderPcm(p, { scope: "current", mix }));
  expect(full.slice(0,6).every(peak => peak > 500)).toBe(true);
  expect(full.slice(6)).toEqual([0,0,0]);
  expect(current[1]).toBeGreaterThan(500);
  current[1] = 0;
  expect(current.every(peak => peak === 0)).toBe(true);
});

test("I10 · o modo leve do ensaio não autoriza um timbre ausente no PCM final", () => {
  const p = staggered();
  p.instruments[4]!.sound = "none";
  expect(() => renderPcm(p, { light: true })).toThrow(/Voz/);
  const mix = { p4: { instrument: "piano" } };
  const accepted = peaks(renderPcm(p, { scope: "current", mix }));
  expect(accepted[4]).toBeGreaterThan(500);
  expect(p.instruments[4]!.sound).toBe("none");
});

test("I10 · a entrega conserva o aviso de substituição e identifica a faixa silenciada", async () => {
  const p = staggered();
  p.instruments[4]!.sound = "none";
  const mix = { p4: { instrument: "piano" }, p3: { mute: true } };
  const request = { format: "mp3", allowSubstitutes: true, scope: "current", mix } as const;
  expect(() => freezeExport(p, { ...request, scope: "full" })).toThrow(/Voz/);
  expect(() => freezeExport(p, { ...request, allowSubstitutes: false })).toThrow(/síntese/);
  const frozen = freezeExport(p, request);
  const before = structuredClone(p);
  const result = await renderArtifact(frozen);
  expect(result.mime).toBe("audio/mpeg");
  expect(result.bytes.length).toBeGreaterThan(48000);
  expect(result.warnings.join(" ")).toMatch(/Voz.*Piano/);
  expect(result.warnings.join(" ")).toMatch(/Piano.*silenciad/i);
  expect(p).toEqual(before);
}, 30000);
