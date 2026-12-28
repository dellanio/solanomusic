import { expect, test } from "vitest";
import { parseProject, readProject, writeProject } from "../../src/core/archive";
import { midiBytes } from "../../src/core/play/midi";
import { collectAttacks } from "../../src/core/ties";
import { messages } from "../core/play/sample";
import { tunePart } from "../../src/web/ensemble/formation";
import { instrumentFor } from "../../src/web/music";
import { tiedGuitar } from "./strings-fixture";

function sample() {
  const p = tiedGuitar();
  const part = p.score.parts[0]!;
  const events = part.measures.flatMap(m=>m.voices[2]!.events);
  const notes = events.filter(e=>e.kind==="note");
  const tuning = instrumentFor(p, part.id).strings!.slice();
  tuning[0] = 63;
  return { p, id:part.id, events, first:notes[0]!, last:notes[1]!, tuning };
}

test.each([true,false])("M07 · manter a casa não pode romper a ligação de Mi entre cordas, com outra altura ligada %s", chord => {
  const { p, id, events, first, last, tuning } = sample();
  if (!chord) for (const note of [first, last]) {
    delete note.extra; delete note.extraTabs;
  }
  const before = structuredClone(p);
  expect(collectAttacks(events).map(n=>n.midi)).toEqual(chord ? [64,55] : [64]);
  expect(() => tunePart(p, id, tuning, 0, "position")).toThrow(/compasso 1.*voz 3.*ligadura/i);
  expect(p).toEqual(before);
});

test("M07 · a mudança de uma única corda não prolonga uma altura antes rearticulada", () => {
  const { p, id, last, tuning } = sample();
  last.midi = 63;
  last.tab!.fret = 4;
  const before = parseProject(p);
  expect(() => tunePart(p, id, tuning, 0, "position")).toThrow(/ligadura/i);
  expect(p).toEqual(before);
});

test.each(["pitch", "position"] as const)("M07 · afinação e capo no limite de 5/8 e 7/8, modo %s", async mode => {
  const { p, id, events, first, last, tuning } = sample();
  const before = structuredClone(p);
  if (mode === "pitch") tunePart(p, id, tuning, 0, mode);
  else tunePart(p, id, before.instruments[0]!.strings!, 2, mode);
  const pitches = mode==="pitch" ? [64,55] : [66,57];
  expect(first.tab).toEqual({ string:1, fret: mode==="pitch" ? 1 : 0 });
  expect(last.tab).toEqual({ string:2, fret:5 });
  expect(first.extraTabs).toEqual([{ string:3, fret:0 }]);
  expect(first).toMatchObject({lyrics:["Ar"],chord:"Mi/Sol",marks:["tie"]});
  expect(p.score.parts[1]).toEqual(before.score.parts[1]);
  expect(p.instruments[0]).toEqual(before.instruments[0]);
  expect(collectAttacks(events).map(n=>[n.midi, n.start, n.duration])).toEqual(
    pitches.map(n=>[n,[3,8],[5,8]]));
  const file = await readProject(await writeProject(p));
  expect(file.status).toBe("ok");
  if (file.status !== "ok") throw new Error("Falha ao reabrir.");
  expect(file.project).toEqual(p);
  const midi = midiBytes(file.project);
  if (mode==="pitch") expect(midi).toEqual(midiBytes(before));
  const track = messages(midi)[1]!;
  expect(track.filter(e=>e.status>>4===9).map(e=>[e.tick,e.data[0]])).toEqual(pitches.map(n=>[1440,n]));
  expect(track.filter(e=>e.status>>4===8).map(e=>[e.tick,e.data[0]])).toEqual(pitches.map(n=>[3840,n]));
});

test("M07 · uma ligadura de expressão conserva os dois ataques", () => {
  const { p, id, first, events, tuning } = sample();
  first.marks = ["slur"];
  tunePart(p, id, tuning, 0, "position");
  expect(collectAttacks(events).map(n=>n.midi)).toEqual([63,55,64,55]);
  expect(first.marks).toEqual(["slur"]);
});
