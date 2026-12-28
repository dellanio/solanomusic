import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { parseProject } from "../../src/core/archive";
import { staffs } from "../../src/core/model";
import { example } from "../../tests/core/play/sample";
import { midiBytes } from "../../src/core/play/midi";
import { reference } from "../../tests/workers/audio/sample";

// Sinal de controle de quatro compassos. Os sinais globais ficam em pautas
// diferentes e as alturas são chaves em som real, inclusive no clarinete.
const project = reference(4);
project.layouts.bpm = 120;
const parts = project.score.parts;
parts[0]!.measures[0]!.bar = "repeatStart";
parts[1]!.measures[1]!.bar = "repeatEnd";
parts[2]!.measures[1]!.bpm = 90;
parts[3]!.measures[2]!.bpm = 60;
for (const part of parts) {
  for (const bar of part.measures.slice(2)) {
    bar.meter = [3, 4];
    bar.voices[0]!.events[0]!.duration = [3, 4];
  }
}
const clarinet = parts[0]!.measures;
clarinet[0]!.voices[0]!.events[0]!.marks = ["p", "tie"];
clarinet[2]!.voices[0]!.events[0]!.marks = ["ff", "program:72"];
clarinet[3]!.voices[0]!.events[0]!.marks = ["staccato"];
const sax = parts[1]!.measures[2]!.voices[0]!.events;
sax[0]!.start = [1, 4];
sax[0]!.duration = [1, 2];
sax.unshift({ id: "sax-rest", kind: "rest", start: [0, 1], duration: [1, 4], hidden: false });
parts[3]!.measures[2]!.voices.push({
  id: "piano-upper", events: [{ id: "upper", kind: "note", midi: 60, start: [0, 1], duration: [3, 4] }],
});

project.layouts.view = "written";
const written = midiBytes(parseProject(project));
project.layouts.view = "concert";
const concert = midiBytes(parseProject(project));
assert.deepEqual(written, concert, "A vista de escrita alterou o som real.");
mkdirSync("build/qa", { recursive: true });
writeFileSync("build/qa/ensaio.mid", written);
writeFileSync("build/qa/ensaio-concerto.mid", concert);
console.log("I08 · Duas vistas, seis partes e " + written.length + " bytes idênticos.");

// SM-20 · o segundo ritornelo começa com anacruse de uma semínima.
const lesson = example(4);
lesson.p.layouts.breaks = [lesson.measures[0]!.id, lesson.measures[2]!.id];
lesson.measures[1]!.bar = lesson.measures[3]!.bar = "repeatEnd";
for (const staff of staffs(lesson.p.score)) {
  const pickup = staff.measures[2]!;
  pickup.pickup = [1, 4];
  for (const voice of pickup.voices) voice.events[0]!.duration = pickup.pickup;
}
writeFileSync("build/qa/exercicios.mid", midiBytes(parseProject(lesson.p)));
