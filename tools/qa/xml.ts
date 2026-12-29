import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { strToU8, zipSync } from "fflate";
import { attributes, manifest, measure, rest, score } from "../../tests/workers/xml/samples";
import { midiBytes } from "../../src/core/play/midi";
import { timing } from "../../src/core/play/timeline";
import { countProject } from "../../src/workers/import/diff";
import { readXml } from "../../src/workers/import/xml";
import { writeXml } from "../../src/workers/export/xml";
import { example } from "../../tests/core/play/sample";
import { controls } from "../../tests/workers/xml/controls";
import { diagram, fiveInFour, fullPiano } from "../../tests/workers/xml/advanced-controls";

/** Notas de controle, uma por compasso. A chave MIDI identifica a coluna. */
function sequence(count: number) {
  const p = controls.marcos();
  const part = p.score.parts[0]!;
  part.measures = part.measures.slice(0, count);
  for (const [i, m] of part.measures.entries()) {
    m.voices[0]!.events = [{ kind: "note", id: "teste-" + i, midi: 60 + i, start: [0, 1], duration: [1, 1] }];
  }
  return p;
}

function forma() {
  const p = sequence(9);
  p.score.title = "M10 · Casas e D.S. al Coda";
  const m = p.score.parts[0]!.measures;
  m[0]!.bar = "repeatStart";
  m[2]!.bar = "repeatEnd";
  for (const [index, mark] of [[1, "volta1"], [3, "volta2"], [4, "segno"],
    [5, "toCoda"], [6, "ds"], [8, "coda"]] as const) m[index]!.voices[0]!.events[0]!.marks = [mark];
  return p;
}

function cruzamento() {
  const { p, measures, part } = example(2);
  p.score.title = "Duas mãos, uma ligadura";
  Object.assign(measures[0]!.voices[0]!.events[0]!, { midi: 72, marks: ["tie"] });
  Object.assign(measures[1]!.voices[0]!.events[0]!, { midi: 72, crossStaff: true });
  for (const [i, bar] of part.staves![0]!.measures.entries()) {
    bar.voices = [{ id: "grave-" + i, events: [
      { kind: "note", id: "baixo-" + i, midi: 48 + i * 2, start: [0, 1], duration: [1, 1] },
    ] }];
  }
  return p;
}

function andamento() {
  const p = sequence(3);
  p.score.title = "Unidade e variação gradual";
  Object.assign(p.layouts, { bpm: 80, tempoUnit: [3, 8] });
  Object.assign(p.score.parts[0]!.measures[1]!, { bpm: 60, tempoUnit: [1, 2], tempoTo: 40 });
  return p;
}

// Sem argumentos de entrada. Somente controles internos entram nos artefatos.
const directory = "build/qa/xml";
mkdirSync(directory, { recursive: true });
const checks = [];
for (const [name, create] of Object.entries({ ...controls, polifonia: fullPiano, diagrama: diagram, quintina: fiveInFour, forma, andamento, cruzamento })) {
  const project = create();
  if (name === "conjunto") {
    for (const part of project.score.parts.slice(0, 2)) {
      Object.assign(part.measures[0]!.voices[0]!.events[0]!, { chord: "C/G" });
    }
  }
  const expected = countProject(project);
  for (const format of ["musicxml", "mxl"] as const) {
    const filename = name + "." + format;
    const { bytes, warnings } = writeXml(project, format);
    const concert = structuredClone(project);
    concert.layouts.view = "concert";
    assert.deepEqual(writeXml(concert, format).bytes, bytes, "Divergência de vistas em " + filename);
    writeFileSync(directory + "/" + filename, bytes);
    const { report, project: reopened } = readXml(bytes, expected);
    if (name === "conjunto") {
      for (const part of reopened.score.parts.slice(0, 2)) {
        const event = part.measures[0]!.voices[0]!.events[0]!;
        assert(event.kind === "note" && event.chord === "C/G", "Cifra em som real alterada em " + filename);
      }
    }
    if (name === "cruzamento") {
      const event = reopened.score.parts[0]!.measures[1]!.voices[0]!.events[0]!;
      assert(event.kind === "note" && event.crossStaff === true, "Mão de origem alterada em " + filename);
      assert.deepEqual(midiBytes(reopened), midiBytes(project), "Ligadura entre pautas alterada em " + filename);
    }
    if (name === "forma" || name === "andamento") {
      assert.deepEqual(timing(reopened).tempos, timing(project).tempos);
      assert.deepEqual(timing(reopened).bars.map(b => b.index), timing(project).bars.map(b => b.index));
      if (format === "musicxml") writeFileSync(directory + "/" + name + ".mid", midiBytes(project));
    }
    checks.push({ filename, expected, report, warnings });
    console.log("SM_XML", filename, bytes.length, "bytes", report.losses.length, "perdas");
  }
}
writeFileSync(directory + "/reabertura.json", JSON.stringify(checks, null, 2) + "\n");

// Controles negativos separados dos onze percursos compatíveis. O primeiro
// conserva as contagens, o segundo elimina uma ligação incompleta.
const head = "<pitch><step>C</step><octave>4</octave></pitch>";
const half = "<note>" + head + "<duration>12</duration>";
const anomalous = {
  deslocamento: "<note><grace/>" + head + "</note><forward><duration>6</duration></forward>" +
    "<note>" + head + "<duration>18</duration></note>",
  ligadura: half + '<tie type="start"/></note>' + half + "</note>",
};
const deviations = [];
for (const [name, body] of Object.entries(anomalous)) {
  const raw = score(measure(attributes + rest) + measure(body, 2));
  const packed = zipSync({
    mimetype: [strToU8("application/vnd.recordare.musicxml"), { level: 0 }],
    "META-INF/container.xml": manifest("score.musicxml"),
    "score.musicxml": raw,
  }, { mtime: new Date(2000, 0, 1) });
  for (const bytes of [raw, packed]) {
    const { format, project, report } = readXml(bytes);
    const copy = readXml(writeXml(project, format).bytes);
    const filename = name + "." + format;
    writeFileSync(directory + "/" + filename, bytes);
    deviations.push({ filename, report, reopened: copy.report });
  }
}
writeFileSync(directory + "/diferencas.json", JSON.stringify(deviations, null, 2) + "\n");

// Variar somente o capotraste e o intervalo escrito da mesma digitação.
// São outros três controles locais, independentes da leitura do Verovio.
for (const [suffix, capo, offset] of [["base", 0, 0], ["oitava", 0, 12], ["capo", 2, 0]] as const) {
  const project = controls.cordas();
  const profile = project.instruments[0]!;
  profile.capo = capo;
  profile.writtenOffset = offset;
  profile.writtenDiatonic = offset ? 7 : 0;
  const event = project.score.parts[0]!.measures[0]!.voices[0]!.events[0]!;
  assert(event.kind === "note");
  event.midi = 60 + capo;
  event.extra = [64 + capo, 67 + capo];
  for (const format of ["musicxml", "mxl"] as const) {
    const { bytes } = writeXml(project, format);
    const again = readXml(bytes).project.score.parts[0]!.measures[0]!.voices[0]!.events[0]!;
    assert(again.kind === "note");
    assert.deepEqual([again.midi, again.extra, again.tab, again.extraTabs],
      [event.midi, event.extra, event.tab, event.extraTabs]);
    writeFileSync(directory + "/cordas-" + suffix + "." + format, bytes);
  }
}
