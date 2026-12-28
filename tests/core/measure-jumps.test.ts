import { expect, test } from "vitest";
import { measureNumber, previewMeasures } from "../../src/core/measures";
import { staffs } from "../../src/core/model";
import { audioPlan } from "../../src/core/play/plan";
import { expandRoute } from "../../src/core/play/route";
import { createScore } from "../../src/web/music";

function sample() {
  const p = createScore("Controle de barras", ["flute", "piano"], 4);
  const lines = staffs(p.score);
  const bars = lines[0]!.measures;
  const bass = lines[2]!.measures;
  for (const [i, m] of bass.entries()) m.voices[3]!.events = [
    { id: "grave-" + i, kind: "note", midi: 48 + i, start: [0,1], duration: [1,1], lyrics: ["ar"] },
  ];
  return { p, bars, bass };
}

function music(p: ReturnType<typeof sample>["p"]) {
  const { seconds, notes } = audioPlan(p);
  return { seconds, attacks: notes.map(({ midi, start, end }) => ({ midi, start, end })) };
}

function halves(p: ReturnType<typeof sample>["p"]) {
  const old = structuredClone(p);
  const result = previewMeasures(p, 1, { kind: "split", at: [1,2] });
  const expected = expandRoute(p.score).flatMap(i => i < 1 ? [i] : i === 1 ? [1,2] : [i + 1]);
  expect(result.route).toEqual(expected);
  expect(music(result.project)).toEqual(music(p));
  expect(p).toEqual(old);
  const restored = previewMeasures(result.project, 1, { kind: "join" }).project;
  expect(expandRoute(restored.score)).toEqual(expandRoute(p.score));
  expect(music(restored)).toEqual(music(p));
  return result.project;
}

test.each(["fine","dc","ds","toCoda"])("dividir mantém %s no fim e preserva o tempo e a letra", mark => {
  const { p, bass, bars } = sample();
  if (mark === "ds") bars[0]!.voices[0]!.events[0]!.marks = ["segno"];
  if (mark === "toCoda") bars[3]!.voices[0]!.events[0]!.marks = ["coda"];
  bass[1]!.voices[3]!.events[0]!.marks = ["accent", mark];
  const parts = staffs(halves(p).score)[2]!.measures;
  const a = parts[1]!.voices[3]!.events[0]!;
  const b = parts[2]!.voices[3]!.events[0]!;
  expect(a).toMatchObject({ id: "grave-1", marks: ["accent", "tie"], lyrics: ["ar"] });
  expect(b.marks).toEqual([mark]);
  expect(b).not.toHaveProperty("lyrics");
});

test.each(["segno", "coda", "volta1", "volta2"])("o início %s vale para as duas metades", mark => {
  const { p, bars } = sample();
  const voice = bars[1]!.voices[0]!;
  voice.events = [
    { id: "antes", kind: "rest", start: [0,1], duration: [1,2], hidden: false },
    { id: "depois", kind: "note", midi: 72, start: [1,2], duration: [1,2], marks: [mark, "f"] },
  ];
  if (mark === "segno") bars[2]!.voices[0]!.events[0]!.marks = ["ds"];
  if (mark === "coda") bars[0]!.voices[0]!.events[0]!.marks = ["toCoda"];
  if (mark === "volta1") {
    bars[0]!.bar = "repeatStart";
    bars[1]!.bar = "repeatEnd";
    bars[2]!.voices[0]!.events[0]!.marks = ["volta2"];
  }
  if (mark === "volta2") {
    bars[0]!.voices[0]!.events[0]!.marks = ["volta1"];
    bars[0]!.bar = "repeatEnd";
  }
  const changed = halves(p).score.parts[0]!.measures;
  expect(changed[1]!.voices[0]!.events[0]!.marks).toEqual([mark]);
  expect(changed[2]!.voices[0]!.events[0]!.marks).toEqual(["f"]);
});

test.each(["fine", "segno", "dc", "coda"])("unir não desloca a fronteira de %s", mark => {
  const { p, bass } = sample();
  bass[mark === "fine" || mark === "dc" ? 1 : 2]!.voices[3]!.events[0]!.marks = [mark];
  const before = structuredClone(p);
  expect(() => previewMeasures(p, 1, { kind: "join" })).toThrow(/sinal|salto|retorno/i);
  expect(p).toEqual(before);
});

test("renumerar em zero, dividir e unir mantém as referências antigas de todas as pautas", () => {
  const { p } = sample();
  const reset = previewMeasures(p, 1, { kind: "renumber", number: 0 }).project;
  const numbered = previewMeasures(reset, 2, { kind: "renumber", number: 30 }).project;
  const divided = halves(numbered);
  for (const [i, line] of staffs(divided.score).entries()) {
    const bars = line.measures;
    const old = staffs(p.score)[i]!.measures;
    expect(bars.map((_, index) => measureNumber(bars, index))).toEqual([1, 0, 1, 30, 31]);
    expect(bars.filter((_, index) => index !== 2).map(m => m.id)).toEqual(old.map(m => m.id));
  }
});
