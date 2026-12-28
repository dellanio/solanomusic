import { strFromU8, strToU8 } from "fflate";
import { expect, test } from "vitest";
import { writeXml } from "../../../src/workers/export/xml";
import { readXml } from "../../../src/workers/import/xml";
import { attributes, bundle, header, measure, rest, score } from "../xml/samples";

const pitch = (step: string) => "<pitch><step>" + step + "</step><octave>4</octave></pitch>";
const grace = (step: string) => '<note><grace slash="yes"/>' + pitch(step) + "<voice>1</voice><type>16th</type></note>";
const change = "<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes>" +
  "<normal-type>eighth</normal-type></time-modification>";
const group = ["F", "", "E"].map((step, i) => "<note>" + (step ? pitch(step) : "<rest/>") +
  "<duration>2</duration><voice>1</voice><type>eighth</type>" + change +
  (i === 1 ? "" : '<notations><tuplet type="' + (i ? "stop" : "start") + '"/></notations>') + "</note>").join("");
const secondVoice = "<backup><duration>24</duration></backup>" +
  rest.replace("</note>", "<voice>2</voice></note>");
const first = attributes + grace("G") + grace("A") + group +
  "<note><rest/><duration>18</duration><voice>1</voice></note>" + secondVoice;
const next = "<note>" + pitch("B") + "<duration>24</duration><voice>1</voice></note>" + secondVoice;
const byPart = score(measure(first) + measure(next, 2));
const inPart = (body: string) => '<part id="P1">' + body + "</part>";
const byTime = strToU8('<score-timewise version="3.1">' + header +
  measure(inPart(first)) + measure(inPart(next), 2) + "</score-timewise>");

test.each([
  ["4.0", byPart], ["3.1", byTime],
] as const)("SM-46 · I09 em %s com duas apojaturas, pausa na tercina e voz paralela", (version, xml) => {
  for (const format of ["musicxml", "mxl"] as const) {
    const bytes = format === "mxl" ? bundle(xml) : xml;
    const original = bytes.slice();
    const imported = readXml(bytes);
    expect(imported.version).toBe(version);
    for (const copy of [imported, readXml(writeXml(imported.project, format).bytes)]) {
      const [bar, after] = copy.project.score.parts[0]!.measures;
      const triplet = bar!.voices[0]!.events.slice(0, 3);
      expect(triplet[0]).toMatchObject({ grace: [67, 69], midi: 65, start: [0, 1] });
      expect(triplet[1]).toMatchObject({ kind: "rest", start: [1, 12] });
      expect(triplet[2]).toMatchObject({ midi: 64, start: [1, 6] });
      expect(triplet[0]?.tuplet).toBeTruthy();
      expect(new Set(triplet.map(e => e.tuplet)).size).toBe(1);
      expect(triplet.every(e => e.duration.join("/") === "1/12")).toBe(true);
      expect(after!.voices[0]!.events).toMatchObject([{ midi: 71, start: [0, 1], duration: [1, 1] }]);
      expect(after!.voices[1]!.events).toMatchObject([{ kind: "rest", start: [0, 1], duration: [1, 1] }]);
      expect(copy.report.losses).toEqual([]);
      expect(copy.report.parts[0]!.checks.anchors.changed).toBe(0);
    }
    expect(bytes).toEqual(original);
  }
});

test.each([
  ["compasso solto na raiz partwise", strFromU8(byPart).replace("</score-partwise>", measure(inPart(next), 3) + "</score-partwise>")],
  ["parte solta na raiz timewise", strFromU8(byTime).replace("</score-timewise>", inPart(measure(next)) + "</score-timewise>")],
  ["nota fora do compasso", strFromU8(byPart).replace("</part>", rest + "</part>")],
  ["nota fora da parte", strFromU8(byTime).replace("</measure>", rest + "</measure>")],
  ["duas razões na mesma nota", strFromU8(byPart).replace(change, change + change)],
  ["duas vozes na mesma nota", strFromU8(byPart).replace("<voice>1</voice>", "<voice>1</voice><voice>2</voice>")],
])("SM-46 · I09 bloqueia %s em XML e MXL sem salvar uma cópia incompleta", (_, source) => {
  const xml = strToU8(source);
  for (const data of [xml, bundle(xml)]) {
    const original = data.slice();
    expect(() => readXml(data)).toThrow(expect.objectContaining({ status: 422 }));
    expect(data).toEqual(original);
  }
});
