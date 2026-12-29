import { strFromU8, strToU8, zipSync } from "fflate";
import { expect, it } from "vitest";
import { readXml } from "../../../src/workers/import/xml";
import { writeXml } from "../../../src/workers/export/xml";
import { attributes, header, manifest, measure, plain, rest, score } from "./samples";

it("avisa sobre o documento alternativo do MXL sem abri-lo como partitura", () => {
  const xml = strFromU8(manifest("principal.musicxml")).replace("</rootfiles>",
    '<rootfile full-path="referencia.pdf" media-type="application/pdf"/></rootfiles>');
  const input = zipSync({
    "META-INF/container.xml": strToU8(xml),
    "principal.musicxml": plain,
    "referencia.pdf": strToU8("Referência sintética sem conteúdo musical"),
  });
  const { report } = readXml(input);
  expect(report.result.measures).toBe(1);
  expect(report.warnings.join(" ")).toMatch(/anexo|alternativ/i);
});

it("recusa anúncio explícito de outro formato no mimetype do MXL", () => {
  const input = zipSync({
    mimetype: [strToU8("application/pdf"), { level: 0 }],
    "META-INF/container.xml": manifest("a.xml"), "a.xml": plain,
  });
  expect(() => readXml(input)).toThrow(expect.objectContaining({ status: 422 }));
});

it("duas chaves de percussão sobre a mesma linha mantêm os sons e avisam sobre o mapa", () => {
  const partList = header.replace("</score-part>",
    '<score-instrument id="i1"><instrument-name>Som A</instrument-name></score-instrument>' +
    '<score-instrument id="i2"><instrument-name>Som B</instrument-name></score-instrument>' +
    '<midi-instrument id="i1"><midi-unpitched>39</midi-unpitched></midi-instrument>' +
    '<midi-instrument id="i2"><midi-unpitched>43</midi-unpitched></midi-instrument></score-part>');
  const notes = ["i1", "i2"].map(id => '<note><unpitched/><duration>12</duration><instrument id="' +
    id + '"/></note>').join("");
  const input = strToU8('<score-partwise version="4.0">' + partList + '<part id="P1">' +
    measure(attributes + notes) + '</part></score-partwise>');
  const first = readXml(input);
  expect(first.report.warnings.join(" ")).toMatch(/c\. 1.*(?:golpe|percussão)/i);
  const again = readXml(writeXml(first.project, "mxl").bytes);
  expect(again.project.score.parts[0]!.measures[0]!.voices[0]!.events).toMatchObject([{ midi: 38 }, { midi: 42 }]);
});

it("sinaliza quando só a nota de base do acorde tem ligadura e ajuste de ataque", () => {
  const base = "<pitch><step>D</step><octave>4</octave></pitch><duration>12</duration>";
  const extra = "<note><chord/><pitch><step>F</step><octave>4</octave></pitch><duration>12</duration></note>";
  const input = score(measure(attributes + '<note dynamics="65" attack="1">' + base + '<tie type="start"/></note>' +
    extra + "<note>" + base + '<tie type="stop"/></note>' + extra));
  const { report } = readXml(input);
  expect(report.warnings.join(" ")).toMatch(/c\. 1.*ligadura.*acorde/i);
  expect(report.warnings.join(" ")).toMatch(/c\. 1.*ataque/i);
});

it("a repetição dupla abre o trecho seguinte e não reinicia no compasso que se encerra", () => {
  const input = readXml(score(measure(attributes + rest) + measure(rest, 2) + measure(rest, 3) + measure(rest, 4)));
  const bars = input.project.score.parts[0]!.measures;
  bars[1]!.bar = "repeatBoth";
  bars[3]!.bar = "repeatEnd";
  const raw = strFromU8(writeXml(input.project).bytes);
  const chunks = raw.split("</measure>");
  expect(chunks[1]).toContain('<repeat direction="backward"');
  expect(chunks[1]).not.toContain('<repeat direction="forward"');
  expect(chunks[2]).toContain('<repeat direction="forward"');
});
