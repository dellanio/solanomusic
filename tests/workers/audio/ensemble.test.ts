import { expect, test } from "vitest";
import { renderPcm, type Pcm } from "../../../src/workers/audio/render";
import { freezeExport, renderArtifact } from "../../../src/workers/export/artifact";
import { audioTracks } from "../../../src/workers/audio/tracks";
import { delayedVoice, staggered } from "./stagger";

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

test("o trecho sem notas da voz dispensa esse timbre e inclui pautas adicionais na verificação", async () => {
  const p = delayedVoice();
  const options = { format: "mp3" as const, allowSubstitutes: true, endMeasure: 0 };
  const report = () => audioTracks(p, options, [{ index: 0 }]);
  expect(report().issues).toEqual([]);
  expect(report().heard).toHaveLength(5);
  expect(report().warnings.join(" ")).toMatch(/Voz.*só pausas/);
  const file = await renderArtifact(freezeExport(p, options));
  expect(Math.abs(file.bytes.length / 24000 - 2.75)).toBeLessThan(0.1);
  expect(file.warnings.join(" ")).toMatch(/Voz.*só pausas/);
  expect(() => freezeExport(p, { ...options, endMeasure: 1 })).toThrow(/Voz.*sem timbre/);

  const voice = p.score.parts[4]!;
  const measures = structuredClone(voice.measures);
  for (const m of measures) {
    m.id += "-extra";
    for (const v of m.voices) {
      v.id += "-extra";
      for (const event of v.events) event.id += "-extra";
    }
  }
  measures[0]!.voices[0]!.events = [{ ...measures[1]!.voices[0]!.events[0]!, id: "entrada" }];
  voice.staves = [{ id: "extra", measures }];
  expect(report().issues.join(" ")).toMatch(/Voz.*sem timbre/);
  expect(() => freezeExport(p, options)).toThrow(/Voz.*sem timbre/);
}, 30000);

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
