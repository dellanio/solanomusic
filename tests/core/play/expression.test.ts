import { expect, test } from "vitest";
import { audioPlan, midiBytes } from "../../../src/web/playback";
import { reference } from "../../workers/audio/sample";
import { messages } from "./sample";

function solo(bars: number) {
  const p = reference(bars);
  p.score.parts.length = 1;
  p.layouts.bpm = 120;
  const measures = p.score.parts[0]!.measures;
  const events = measures.map(m => m.voices[0]!.events[0]!);
  return { p, measures, events };
}

test("a duração ajustada prevalece sobre a articulação e respeita a ligadura e o BPM seguinte", () => {
  const { p, measures, events } = solo(2);
  Object.assign(events[0]!, { midi: 65, gate: 75, marks: ["staccato", "tie"] });
  Object.assign(events[1]!, { midi: 65 });
  measures[1]!.bpm = 60;
  const before = structuredClone(p);
  const plan = audioPlan(p);
  expect(plan.notes).toHaveLength(1);
  expect(plan.notes[0]!.end).toBe(4);
  expect(plan.seconds).toBe(6);
  const [clock, track] = messages(midiBytes(p));
  expect(track!.filter(e => e.status === 128).map(e => e.tick)).toEqual([5760]);
  expect(clock!.at(-1)!.tick).toBe(7680);
  expect(p).toEqual(before);
});

test("nenhuma duração inválida vaza para a nota vizinha", () => {
  const { p, events } = solo(2);
  for (const gate of [0, -1, 1.5, 101, NaN]) {
    Object.assign(events[0]!, { gate });
    expect(() => midiBytes(p)).toThrow(/duração.*execução/i);
  }
});

test("apojaturas com altura explícita entram uma vez antes do acorde em cada visita", () => {
  const { p, measures, events } = solo(1);
  Object.assign(events[0]!, { midi: 64, extra: [67], grace: [61, 62], marks: ["acciaccatura"] });
  measures[0]!.bar = "repeatEnd";
  const before = structuredClone(p);
  const plan = audioPlan(p);
  expect(plan.notes.map(n => n.midi)).toEqual([61,62,64,67,61,62,64,67]);
  expect(plan.notes.map(n => n.start)).toEqual([
    0, plan.notes[0]!.end, plan.notes[1]!.end, plan.notes[1]!.end,
    2, plan.notes[4]!.end, plan.notes[5]!.end, plan.notes[5]!.end,
  ]);
  expect(plan.notes[2]!.end).toBe(2);
  expect(plan.seconds).toBe(4);
  const track = messages(midiBytes(p))[1]!;
  const starts = track.filter(e => e.status === 144);
  const stops = track.filter(e => e.status === 128);
  expect(starts.map(e => e.data[0])).toEqual(plan.notes.map(n => n.midi));
  expect(stops).toHaveLength(starts.length);
  starts.forEach((e, i) => {
    expect(e.tick / 1920).toBeCloseTo(plan.notes[i]!.start, 9);
    expect(stops[i]!.tick).toBeGreaterThan(e.tick);
  });
  expect(p).toEqual(before);
});

test("ornamento que não cabe no ataque pede revisão em vez de omitir ou deslocar a próxima nota", () => {
  const { p, measures, events } = solo(1);
  Object.assign(events[0]!, { duration: [1,960], grace: [61,62,63,64] });
  measures[0]!.voices[0]!.events.push({
    id: "final", kind: "note", midi: 65, start: [1,960], duration: [959,960],
  });
  expect(() => audioPlan(p)).toThrow(/ornamento.*n0/i);
  expect(() => midiBytes(p)).toThrow(/ornamento.*n0/i);
});

test("marcato destaca mais que acento e forte-piano desemboca em piano", () => {
  const { p, events } = solo(6);
  const marks = ["tenuto", "accent", "marcato", "fp", "", "p"];
  events.forEach((e,i) => { if (marks[i]) e.marks = [marks[i]!]; });
  const notes = audioPlan(p).notes;
  expect(notes[0]!.end).toBe(2);
  expect(notes[1]!.velocity).toBeGreaterThan(notes[0]!.velocity);
  expect(notes[2]!.velocity).toBeGreaterThan(notes[1]!.velocity);
  expect(notes[3]!.velocity).toBeGreaterThan(notes[4]!.velocity);
  expect(notes[4]!.velocity).toBe(notes[5]!.velocity);
  expect(messages(midiBytes(p))[1]!.filter(e => e.status === 144).map(e => e.data[1]))
    .toEqual(notes.map(n => n.velocity));
});

test("o plano avisa quando alturas ou durações faltam e separa sinais aproximados dos visuais", () => {
  const { p, events } = solo(2);
  Object.assign(events[0]!, { marks: ["fermata", "trill", "ritardando"] });
  Object.assign(events[1]!, { grace: [59] });
  const plan: { seconds: number; warnings?: string[] } = audioPlan(p);
  const notice = plan.warnings?.join(" ") ?? "";
  expect(notice).toMatch(/apenas.*fermata/i);
  expect(notice).toMatch(/trinado/i);
  expect(notice).toMatch(/ritardando/i);
  expect(notice).toMatch(/aproxima.*ornamento/i);
  expect(plan.seconds).toBe(4);
  expect(audioPlan(p, { startMeasure: 1 }).notes.map(n => n.midi).slice(0,1)).toEqual([59]);
});

test("o metrônomo MIDI distingue semínima, semínima pontuada e subdivisão dos grupos irregulares", () => {
  const { p, measures, events } = solo(3);
  measures[0]!.meter = [3,4];
  measures[1]!.meter = [6,8];
  measures[2]!.meter = [7,8];
  Object.assign(measures[2]!, { groups: [3,2,2] });
  events[0]!.duration = [3,4];
  events[1]!.duration = [3,4];
  events[2]!.duration = [7,8];
  const conductor = messages(midiBytes(p))[0]!;
  expect(conductor.filter(e => e.type === 88).map(e => e.data)).toEqual([
    [3,2,24,8],[6,3,36,8],[7,3,12,8],
  ]);
  expect(conductor.filter(e => e.type === 81)).toHaveLength(1);
});
