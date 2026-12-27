import { expect, test } from "vitest";
import ensemble from "../fixtures/ensemble.json";
import { parseProject } from "../../src/core/archive";
import { makeTriplet } from "../../src/core/region";
import { createScore } from "../../src/web/music";
import { midiBytes, play, renderAudio } from "../../src/web/playback";

// Leitor de teste independente. Confere os tamanhos declarados e o tempo absoluto.
function read(bytes: Uint8Array) {
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const decoder = new TextDecoder();
  expect(decoder.decode(bytes.slice(0, 4))).toBe("MThd");
  expect(data.getUint32(4)).toBe(6);
  expect(data.getUint16(8)).toBe(1);
  expect(data.getUint16(12)).toBe(960);
  let cursor = 14;
  function variable() {
    let value = 0;
    for (let i = 0; i < 4; i++) {
      const byte = bytes[cursor++]!;
      value = value * 128 + (byte & 127);
      if (byte < 128) return value;
    }
    throw new Error("Duração inválida.");
  }

  const tracks = Array.from({ length: data.getUint16(10) }, () => {
    expect(decoder.decode(bytes.slice(cursor, cursor + 4))).toBe("MTrk");
    const end = cursor + 8 + data.getUint32(cursor + 4);
    cursor += 8;
    let tick = 0;
    const events = [];
    while (cursor < end) {
      tick += variable();
      const status = bytes[cursor++]!;
      const type = status === 255 ? bytes[cursor++]! : null;
      const length = status === 255 ? variable() : status >> 4 === 12 ? 1 : 2;
      const payload = Array.from(bytes.slice(cursor, cursor + length));
      events.push({ tick, status, type, payload });
      cursor += length;
    }
    expect(cursor).toBe(end);
    expect(events.at(-1)).toMatchObject({ status: 255, type: 47, payload: [] });
    return events;
  });
  expect(cursor).toBe(bytes.length);
  return tracks;
}

test("M08 e I08: MIDI tipo 1 apresenta altura real, fórmula, andamento, programas e percussão", () => {
  const p = parseProject(ensemble);
  p.layouts.bpm = 120;
  const bytes = midiBytes(p);
  p.layouts.view = "concert";
  expect(midiBytes(p)).toEqual(bytes);
  const tracks = read(bytes);
  expect(tracks).toHaveLength(7);
  expect(tracks[0]!.find((e) => e.type === 81)?.payload).toEqual([7, 161, 32]);
  expect(tracks[0]!.find((e) => e.type === 88)?.payload).toEqual([4, 2, 24, 8]);
  const clarinet = tracks[1]!;
  expect(new TextDecoder().decode(Uint8Array.from(clarinet.find((e) => e.type === 3)!.payload))).toBe(
    "Clarinete em Si♭",
  );
  expect(clarinet.find((e) => e.status === 192)?.payload).toEqual([71]);
  expect(clarinet.find((e) => e.status === 144)?.payload[0]).toBe(60);
  expect(clarinet.find((e) => e.status === 128)?.tick).toBe(3840);
  expect(tracks[6]!.find((e) => e.status === 153)?.payload[0]).toBe(38);
  expect(tracks[6]!.find((e) => e.status === 137)?.tick).toBe(3840);
});

test("tercinas, prolongamento, expressividade e pausas usam tempos absolutos", () => {
  const p = createScore("Teste", "piano", 1);
  const events = p.score.parts[0]!.measures[0]!.voices[0]!.events;
  events.splice(
    0,
    1,
    { kind: "rest", id: "r1", duration: [1, 4], start: [0, 1], hidden: false },
    { kind: "note", id: "n1", duration: [1, 4], start: [1, 4], midi: 60 },
    { kind: "rest", id: "r2", duration: [1, 2], start: [1, 2], hidden: false },
  );
  p.score = makeTriplet(p.score, "n1");
  const notes = p.score.parts[0]!.measures[0]!.voices[0]!.events;
  notes[1]!.marks = ["tie", "p"];
  notes[3]!.marks = ["accent", "f", "staccato"];
  const track = read(midiBytes(p))[1]!;
  const ons = track.filter((e) => e.status === 144);
  const offs = track.filter((e) => e.status === 128);
  expect(ons.map((e) => e.tick)).toEqual([960, 1600]);
  expect(offs[0]!.tick).toBe(1600);
  expect(offs[1]!.tick).toBeLessThan(1920);
  expect(ons[1]!.payload[1]).toBeGreaterThan(ons[0]!.payload[1]!);
  expect(track.at(-1)!.tick).toBe(3840);
});

test("repete barras simples, conserva anacruse e atualiza a fórmula", () => {
  const p = createScore("Ensaio", "flute", 2);
  const [a, b] = p.score.parts[0]!.measures;
  a!.pickup = [1, 16];
  a!.voices = [
    { id: "v0", events: [{ kind: "note", id: "n1", start: [0, 1], duration: [1, 16], midi: 60 }] },
  ];
  b!.meter = [3, 4];
  b!.voices = [
    { id: "v1", events: [{ kind: "note", id: "n2", start: [0, 1], duration: [3, 4], midi: 60 }] },
  ];
  b!.bar = "repeatEnd";
  const [tempo, track] = read(midiBytes(p));
  expect(tempo!.filter((e) => e.type === 88).map((e) => e.tick)).toEqual([0, 240, 3120, 3360]);
  expect(track!.filter((e) => e.status === 144).map((e) => e.tick)).toEqual([0, 240, 3120, 3360]);
  expect(track!.at(-1)!.tick).toBe(6240);
});

test("previne saídas silenciosas e início fora do projeto", async () => {
  const p = createScore("Vazio", "guitar", 2);
  await expect(renderAudio(p)).rejects.toThrow(/nota/);
  expect(() => play(p, 1, () => {}, 2)).toThrow(/compasso/);
  expect(() => play(p, 1, () => {})).toThrow(/nota/);
});
