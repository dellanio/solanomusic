import { strFromU8 } from "fflate";
import { it, expect } from "vitest";
import { profile } from "../../../src/core/instruments/profile";
import { writeXml } from "../../../src/workers/export/xml";
import { readXml } from "../../../src/workers/import/xml";
import { guitar } from "./controls";

it("numera as seis cordas sem acrescentar linhas visíveis à pauta tradicional", () => {
  const project = guitar();
  const { bytes } = writeXml(project);
  const xml = strFromU8(bytes);
  expect(xml).toContain("<clef><sign>G</sign><line>2</line></clef>");
  expect(xml).toContain("<staff-lines>6</staff-lines>");
  expect(xml).toContain('<line-detail line="6" print-object="no"/>');
  expect(xml).toContain('<staff-tuning line="6"><tuning-step>E</tuning-step><tuning-octave>4</tuning-octave>');
  const roundTrip = readXml(bytes).project;
  expect(roundTrip.instruments[0]).toMatchObject({
    clef: "treble", lines: 5, strings: [64, 59, 55, 50, 45, 40], capo: 2, writtenOffset: 12,
  });
  expect(roundTrip.score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({
    midi: 62, extra: [66, 69], tab: { string: 4, fret: 10 },
    extraTabs: [{ string: 1, fret: 0 }, { string: 2, fret: 8 }],
  });
});

it("alinha uma afinação reentrante de quatro cordas ao topo da pauta de cinco linhas", () => {
  const project = guitar();
  const uke = profile("ukulele");
  project.instruments = [uke];
  const part = project.score.parts[0]!;
  part.instrumentId = uke.id;
  part.measures[0]!.voices[0]!.events = [{
    id: "solta", kind: "note", start: [0, 1], duration: [1, 1], midi: uke.strings![0]!, tab: { string: 1, fret: 0 },
  }];
  const { bytes } = writeXml(project);
  const xml = strFromU8(bytes);
  expect(xml).toContain("<staff-lines>5</staff-lines>");
  expect(xml.match(/<staff-tuning line="\d+">/g)).toEqual([5, 4, 3, 2].map(i => '<staff-tuning line="' + i + '">'));
  const result = readXml(bytes);
  expect(result.project.instruments[0]).toMatchObject({ strings: uke.strings, lines: 5 });
  expect(result.report.losses).toEqual([]);
});

it("informa a diferença de reprodução observada na TAB com capotraste e transposição", () => {
  const { warnings } = writeXml(guitar(), "mxl");
  expect(warnings.join(" ")).toMatch(/TAB.*(oitava|transposi)/i);
  expect(warnings.join(" ")).toMatch(/TAB.*capotraste/i);
});

it("avisa sobre digitação incompleta sem perder as alturas do acorde", () => {
  const project = guitar();
  const chord = project.score.parts[0]!.measures[0]!.voices[0]!.events[0]!;
  if (chord.kind !== "note") throw new Error("Controle sem acorde.");
  delete chord.extraTabs;
  const { bytes, warnings } = writeXml(project);
  expect(warnings.join(" ")).toMatch(/c\. 1.*TAB.*(incompleta|sem digitação)/i);
  const again = readXml(bytes);
  expect(again.project.score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({ midi: 62, extra: [66, 69] });
});
