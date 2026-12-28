import { unzipSync } from "fflate";
import { expect, test } from "vitest";
import { midiBytes } from "../../../src/core/play/midi";
import { crc32 } from "../../../src/core/zip";
import { freezeExport, renderArtifact } from "../../../src/workers/export/artifact";
import { messages } from "../../core/play/sample";
import { concert, fourStaves } from "./midi-fixture";

const grouped = { format: "midi", midiGroups: true } as const;
const names = ["01 de 02 - r18.mid", "02 de 02 - r18.mid"];

test("SM-53 · o pedido convencional mantém o MIDI até o 15º canal e jamais troca o formato sem autorização", async () => {
  const p = concert();
  const bytes = midiBytes(p, { endMeasure: 0 });
  // Medidas do gerador original na revisão 2cb52e95.
  expect([bytes.length, crc32(bytes)]).toEqual([396, 1463638694]);
  const channels = messages(bytes).flat().filter(e => e.status >> 4 === 9).map(e => e.status & 15);
  expect(new Set(channels)).toHaveLength(16);
  const ordinary = await renderArtifact(freezeExport(p, { ...grouped, endMeasure: 0 }, 18));
  expect(ordinary.bytes).toEqual(bytes);
  expect(ordinary.mime).toBe("audio/midi");
  expect(ordinary.name).toMatch(/r18\.mid$/);
  await expect(renderArtifact(freezeExport(p, { format: "midi" }))).rejects.toThrow(/15 canais.*ZIP/i);
  expect(() => midiBytes(p)).toThrow(/15 canais/i);
});

test("SM-53 · a autorização gera dois MIDI da revisão congelada com condutor comum e piano indiviso", async () => {
  const p = concert();
  const ids = p.score.parts.map(t => t.id);
  const before = structuredClone(p);
  const snapshot = freezeExport(p, grouped, 18, "exportar-grupos");
  p.score.title = "Outra revisão";
  p.score.parts[4]!.measures[1]!.bpm = 180;
  p.score.parts.splice(0, 1);
  const file = await renderArtifact(snapshot);
  expect(file).toMatchObject({
    name: "Teste vozes · grade · r18.zip", revision: 18, scoreId: before.score.id,
    requestId: "exportar-grupos", mime: "application/zip",
  });
  expect(file.warnings.join(" ")).toMatch(/16 vozes.*15 canais.*2 arquivos.*canal 10/i);
  const entries = unzipSync(file.bytes);
  expect(Object.keys(entries)).toEqual(names);
  const first = entries[names[0]!]!;
  const second = entries[names[1]!]!;
  expect(first).toEqual(midiBytes(before, { parts: ids.slice(0, 3) }));
  expect(second).toEqual(midiBytes(before, { parts: ids.slice(3) }));
  expect([crc32(first), crc32(second)]).toEqual([3534298313, 231363173]);
  const files = [first, second].map(bytes => {
    const header = new DataView(bytes.buffer, bytes.byteOffset);
    expect([header.getUint16(8), header.getUint16(12)]).toEqual([1, 960]);
    return messages(bytes);
  });
  expect(files[0]![0]).toEqual(files[1]![0]);
  expect(files[0]![0]!.filter(e => e.type === 81).map(e => e.tick)).toEqual([0,3840,7680,11520,15360]);
  const tracks = files.flatMap(f => f.slice(1));
  expect(tracks.map(t => new TextDecoder().decode(Uint8Array.from(t[0]!.data))))
    .toEqual(before.instruments.map(i => i.name));
  expect(tracks.map(t => t.at(-1)!.tick)).toEqual([19200,19200,19200,19200,19200]);
  const on = tracks.flat().filter(e => e.status >> 4 === 9);
  expect(on).toHaveLength(83);
  expect(on.filter(e => e.status === 153).map(e => e.data[0])).toEqual([38,38,38,38,38]);
  for (const track of tracks) {
    const live = new Set<string>();
    for (const e of track) {
      const key = (e.status & 15) + "/" + e.data[0];
      if (e.status >> 4 === 9) {
        expect(live.has(key)).toBe(false);
        live.add(key);
      }
      if (e.status >> 4 === 8) expect(live.delete(key)).toBe(true);
    }
    expect(live.size).toBe(0);
  }
  expect((await renderArtifact(snapshot)).bytes).toEqual(file.bytes);
  expect(snapshot.project).toEqual(before);
});

test("SM-53 · uma única parte com 16 vozes ocupa dois arquivos com o mesmo nome de pista", async () => {
  const p = fourStaves();
  const partId = p.score.parts[0]!.id;
  const file = await renderArtifact(freezeExport(p, { ...grouped, partId }, 18));
  expect(file.name).toContain("01 Piano · r18.zip");
  const tracks = Object.values(unzipSync(file.bytes)).map(bytes => messages(bytes)[1]!);
  expect(tracks).toHaveLength(2);
  for (const track of tracks) expect(new TextDecoder().decode(Uint8Array.from(track[0]!.data))).toBe("Piano");
  const notes = tracks.flat().filter(e => e.status >> 4 === 9);
  expect(notes.map(e=>e.data[0])).toEqual(Array.from({ length: 16 }, (_, i) => 48 + i));
  expect(notes.some(e=>e.status===153)).toBe(false);
  expect(file.warnings.join(" ")).toMatch(/parte.*dividida/i);
});

test("SM-53 · manter percurso linear e corte A–B ao separar a grade", async () => {
  const p = concert();
  const options = { ...grouped, startMeasure: 1, endMeasure: 2, linear: true };
  const file = await renderArtifact(freezeExport(p, options, 18));
  const ids = p.score.parts.map(t=>t.id);
  const entries = Object.values(unzipSync(file.bytes));
  expect(entries).toEqual([ids.slice(0,3), ids.slice(3)].map(parts => midiBytes(p, { ...options, parts })));
  for (const bytes of entries) expect(messages(bytes)[0]!.at(-1)!.tick).toBe(7680);
});
