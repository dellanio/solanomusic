import { strFromU8 } from "fflate";
import { expect, it } from "vitest";
import { previewMeasures } from "../../../src/core/measures";
import { writeXml } from "../../../src/workers/export/xml";
import { readXml } from "../../../src/workers/import/xml";
import { diagram, fiveInFour } from "./advanced-controls";
import { attributes, measure, score } from "./samples";
import { verses } from "./controls";

it("emite e reconhece a elisão e o idioma de cada estrofe", () => {
  const p = verses();
  const voice = p.score.parts[0]!.measures[0]!.voices[0]!;
  voice.lyricLanguages = ["pt-BR", "fr"];
  Object.assign(voice.events[0]!, { lyrics: ["A‿e", "Un"] });
  const { bytes } = writeXml(p);
  const xml = strFromU8(bytes);
  expect(xml).toContain('<text xml:lang="pt-BR">A</text><elision>‿</elision><text xml:lang="pt-BR">e</text>');
  expect(xml).toContain('<text xml:lang="fr">Un</text>');
  const { project, report } = readXml(bytes);
  expect(project.score.parts[0]!.measures[0]!.voices[0]).toMatchObject({
    lyricLanguages: ["pt-BR", "fr"], events: [
      { lyrics: ["A‿e", "Un"] }, { kind: "rest" }, { lyrics: ["ve"] }, { lyrics: ["", "a-"] },
    ],
  });
  expect(report.warnings.join(" ")).not.toMatch(/elisi|idioma/i);
});

it("avisa se mais de um idioma é indicado para a mesma estrofe na voz", () => {
  const pitch = "<pitch><step>D</step><octave>4</octave></pitch>";
  const lyric = (lang: string) => "<note>" + pitch + '<duration>12</duration><lyric><text xml:lang="' + lang +
    '">A</text></lyric></note>';
  const r = readXml(score(measure(attributes + lyric("pt-BR") + lyric("fr"))));
  expect(r.report.warnings.join(" ")).toMatch(/c\. 1.*idioma/i);
  expect(r.project.score.parts[0]!.measures[0]!.voices[0]!.lyricLanguages).toEqual(["pt-BR"]);
});

it("um diagrama compatível conserva dedos, pestana e capotraste e não ganha outro ataque", () => {
  const p = diagram();
  const first = p.score.parts[0]!.measures[0]!.voices[0]!.events[0]!;
  const { bytes } = writeXml(p);
  const xml = strFromU8(bytes);
  expect(xml).toContain("<frame-strings>6</frame-strings>");
  expect(xml).toContain('<string>6</string><fret>1</fret><fingering>1</fingering><barre type="start"/>');
  expect(xml).toContain('<string>1</string><fret>1</fret><fingering>1</fingering><barre type="stop"/>');
  const r = readXml(writeXml(p, "mxl").bytes);
  expect(r.report.result).toMatchObject({ notes: 3, chords: 1, tabs: 3 });
  expect(r.project.score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({
    chord: "G", diagram: first.kind === "note" ? first.diagram : undefined,
  });
  expect(r.report.warnings.join(" ")).not.toMatch(/diagrama/i);
});

it("avisa sobre a afinação independente do diagrama e a revisão pendente da cifra", () => {
  const p = diagram();
  const first = p.score.parts[0]!.measures[0]!.voices[0]!.events[0]!;
  if (first.kind !== "note" || !first.diagram) throw new Error("Controle sem diagrama.");
  first.diagram.capo = 0;
  first.chordReview = { original: "F", semitones: 2, reason: "diagram" };
  const alerts = writeXml(p).warnings.join(" ");
  expect(alerts).toMatch(/c\. 1.*diagrama.*(capotraste|afinação)/i);
  expect(alerts).toMatch(/c\. 1.*(pendente|revisão).*cifra/i);
});

it("a quintina inclui uma pausa e mantém a pulsação até o compasso seguinte", () => {
  const p = fiveInFour();
  const { bytes } = writeXml(p);
  const xml = strFromU8(bytes);
  expect(xml.match(/<actual-notes>5<\/actual-notes><normal-notes>4<\/normal-notes><normal-type>16th<\/normal-type>/g)).toHaveLength(5);
  const reopened = readXml(writeXml(p, "mxl").bytes);
  const bars = reopened.project.score.parts[0]!.measures;
  const events = bars[0]!.voices[0]!.events.slice(0, 5);
  expect(events[2]!.kind).toBe("rest");
  expect(events[0]!.tuplet).toBeTruthy();
  expect(new Set(events.map(e => e.tuplet)).size).toBe(1);
  for (const e of events) expect(e).toMatchObject({ duration: [1, 20], ratio: { actual: 5, normal: 4, unit: 16 } });
  expect(bars[1]!.voices[0]!.events[0]).toMatchObject({ midi: 65, start: [0, 1] });
  expect(reopened.report.warnings.join(" ")).not.toMatch(/quiáltera|tercina/i);
});

it("um grupo misto conserva os tempos e não recebe uma razão uniforme falsa", () => {
  const event = (d: number) => "<note><rest/><duration>" + d + "</duration><type>eighth</type>" +
    "<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification></note>";
  const r = readXml(score(measure(attributes + event(1) + event(2) + event(3) + "<note><rest/><duration>18</duration></note>")));
  const events = r.project.score.parts[0]!.measures[0]!.voices[0]!.events;
  expect(events.map(e => e.duration)).toEqual([[1, 24], [1, 12], [1, 8], [3, 4]]);
  expect(events.every(e => !e.tuplet)).toBe(true);
  expect(r.report.warnings.join(" ")).toMatch(/c\. 1.*(quiáltera|tercina)/i);
});

it("reconhece a quintina ao duplicar e protege a divisão interna do grupo", () => {
  const p = fiveInFour();
  // O controle deriva de duas vozes com ligaduras de expressão até a
  // barra seguinte. Duplicar ali mudaria o destino dos dois gestos.
  expect(() => previewMeasures(p, 0, { kind: "duplicate" })).toThrow(/ligadura/i);
  for (const v of p.score.parts[0]!.measures[0]!.voices) {
    const last = v.events.at(-1)!;
    expect(last.marks).toContain("slur");
    delete last.marks;
  }
  const duplicate = previewMeasures(p, 0, { kind: "duplicate" });
  const bars = duplicate.project.score.parts[0]!.measures;
  expect(bars[1]!.voices[0]!.events[0]!.tuplet).not.toBe(bars[0]!.voices[0]!.events[0]!.tuplet);
  expect(() => previewMeasures(p, 0, { kind: "split", at: [1, 10] })).toThrow(/quiáltera|quintina/i);
});

it("avisa sobre as barras de união manuais sem converter o agrupamento em acento", () => {
  const p = fiveInFour();
  Object.assign(p.score.parts[0]!.measures[0]!.voices[0]!.events[1]!, { beam: "join" });
  const result = writeXml(p);
  expect(result.warnings.join(" ")).toMatch(/c\. 1.*(barra.*união|haste|agrupamento manual)/i);
});
