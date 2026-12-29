import { expect, test } from "vitest";
import { cases, editAndReopen } from "../../qa/perfis-controle";
import { staffs, type Score } from "../../../src/core/model";
import { writeXml } from "../../../src/workers/export/xml";
import { readXml } from "../../../src/workers/import/xml";

function attacks(score: Score) {
  return staffs(score).map(staff => staff.measures.map(bar => bar.voices.map(voice =>
    voice.events.flatMap(event => event.kind === "note"
      ? [{start:event.start, duration:event.duration, midi:event.midi, tab:event.tab, head:event.head}]
      : []))));
}

test.each(cases)("SM-36 · $id confere limites de altura e posições em XML e MXL", async row => {
  const { project } = await editAndReopen(row);
  // MIDI 0 é Dó−1. A oitava negativa não existe no tipo octave do esquema.
  // Confira o bloqueio antes de editar a cópia de ensaio para o primeiro Dó válido.
  if (row.pitches[0] === 0) {
    const original = structuredClone(project);
    for (const format of ["musicxml","mxl"] as const) {
      expect(() => writeXml(project,format)).toThrow(row.name + ", c. 1, pauta 1, voz 1 — MIDI 0");
    }
    expect(project).toEqual(original);
    const low = project.score.parts[0]!.measures[0]!.voices[0]!.events[0]!;
    if (low.kind !== "note" || low.midi !== 0) throw new Error("Controle MIDI 0 ausente");
    low.midi = 12;
  }
  const reference = attacks(project.score);
  for (const format of ["musicxml","mxl"] as const) {
    const { project: copy } = readXml(writeXml(project,format).bytes);
    const instrument = copy.instruments[0]!;
    expect(instrument.name).toBe(row.name);
    expect(instrument.writtenOffset).toBe(row.offset);
    expect(instrument.writtenDiatonic).toBe(row.diatonic);
    expect(instrument.lines ?? 5).toBe(row.lines);
    expect(instrument.clef).toBe(row.clef);
    if (row.program !== null) expect(instrument.program).toBe(row.program);
    expect(attacks(copy.score)).toEqual(reference);
  }
});
