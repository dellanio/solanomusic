import { strFromU8 } from "fflate";
import { expect, it } from "vitest";
import { writeXml } from "../../../src/workers/export/xml";
import { readXml } from "../../../src/workers/import/xml";
import { ensemble, verses } from "./controls";
import { attributes, measure, score } from "./samples";

it("escreve a armadura de cada transpositor e volta ao tom real da grade", () => {
  const project = ensemble();
  for (const part of project.score.parts) part.measures[0]!.key = "C";
  const output = writeXml(project);
  const parts = strFromU8(output.bytes).split(/<part id="P\d+">/);
  expect(parts[1]).toContain("<fifths>2</fifths>");
  expect(parts[2]).toContain("<fifths>3</fifths>");
  expect(parts[3]).toContain("<fifths>0</fifths>");
  const imported = readXml(output.bytes);
  expect(imported.project.score.parts.map(p => p.measures[0]!.key)).toEqual(["C", "C", "C", "C", "C", "C"]);
});

it("considera a transposição mesmo quando key vem antes de transpose no XML de origem", () => {
  const attrs = attributes.replace("<time>", "<key><fifths>2</fifths><mode>major</mode></key><time>")
    .replace("</attributes>", "<transpose><diatonic>-1</diatonic><chromatic>-2</chromatic></transpose></attributes>");
  const result = readXml(score(measure(attrs + "<note><pitch><step>D</step><octave>4</octave></pitch><duration>24</duration></note>")));
  const bar = result.project.score.parts[0]!.measures[0]!;
  expect(bar.voices[0]!.events[0]).toMatchObject({ midi: 60 });
  expect(bar.key).toBe("C");
});

it("conserva 3+2 em 5/8 até nova indicação e distingue a referência da contagem consecutiva", () => {
  const attrs = "<attributes><divisions>2</divisions><time><beats>3+2</beats><beat-type>8</beat-type></time></attributes>";
  const rest = "<note><rest/><duration>5</duration></note>";
  const simple = attrs.replace("3+2", "5");
  const source = readXml(score(measure(attrs + rest, 27) + measure(rest, 28) + measure(simple + rest, 80)));
  const bars = source.project.score.parts[0]!.measures;
  expect(bars[0]).toMatchObject({ meter: [5, 8], groups: [3, 2], startNumber: 27 });
  expect(bars[1]).toMatchObject({ meter: [5, 8], groups: [3, 2] });
  expect(bars[1]).not.toHaveProperty("startNumber");
  expect(bars[2]).toMatchObject({ meter: [5, 8], startNumber: 80 });
  expect(bars[2]).not.toHaveProperty("groups");
  const exported = writeXml(source.project);
  const text = strFromU8(exported.bytes);
  expect(text.match(/<beats>3\+2<\/beats>/g)).toHaveLength(2);
  expect(text.match(/<measure number="\d+">/g)).toEqual([27, 28, 80].map(i => '<measure number="' + i + '">'));
  const packed = readXml(writeXml(source.project, "mxl").bytes);
  expect(packed.project.score.parts[0]!.measures[2]).toMatchObject({ startNumber: 80 });
});

it("explica a conversão de números de compasso não numéricos", () => {
  const source = score(measure(attributes + "<note><rest/><duration>24</duration></note>").replace('number="1"', 'number="12a"'));
  expect(readXml(source).report.warnings.join(" ")).toMatch(/c\. 1.*numera/i);
});

it("sinaliza duração de execução específica sem encurtar a figura escrita", () => {
  const project = verses();
  const event = project.score.parts[0]!.measures[0]!.voices[0]!.events[0]!;
  if (event.kind !== "note") throw new Error("Controle sem nota.");
  event.gate = 63;
  const output = writeXml(project);
  expect(output.warnings.join(" ")).toMatch(/c\. 1.*(duração|execução).*63%/i);
  expect(readXml(output.bytes).project.score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({ duration: [1, 4] });
});
