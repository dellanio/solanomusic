import { expect, test } from "vitest";
import { writeXml } from "../../../src/workers/export/xml";
import { readXml } from "../../../src/workers/import/xml";
import { ensemble } from "./controls";
import { attributes, bundle, measure, ornament, rest, score } from "./samples";

const head = "<pitch><step>C</step><octave>4</octave></pitch>";
const moved = "<note><grace/>" + head + "</note><forward><duration>6</duration></forward>" +
  "<note>" + head + "<duration>18</duration></note>";

test("SM-47 · a comparação por parte confere as duas mãos e a percussão em som real", () => {
  const p = ensemble();
  const { report } = readXml(writeXml(p, "mxl").bytes);
  const parts = Reflect.get(report, "parts");
  expect(parts).toHaveLength(6);
  expect(parts[0]).toMatchObject({
    name: "Clarinete em Si♭", source: { parts: 1, notes: 1 }, result: { parts: 1, notes: 1 },
    checks: { pitches: { checked: 1, changed: 0 } }, issues: [],
  });
  expect(parts[3]).toMatchObject({
    source: { voices: 2, notes: 2 }, result: { voices: 2, notes: 2 },
    checks: { anchors: { checked: 2, changed: 0 } }, issues: [],
  });
  expect(parts[5]).toMatchObject({
    source: { percussion: 1 }, result: { percussion: 1 },
    checks: { pitches: { checked: 1, changed: 0 } }, issues: [],
  });
});

test.each([ornament, bundle(ornament)])("a apojatura não recebe duração nem desloca o compasso seguinte", bytes => {
  const { report } = readXml(bytes);
  expect(report).toMatchObject({ parts: [{
    checks: {
      anchors: { checked: 6, changed: 0 }, durations: { checked: 5, changed: 0 },
      pitches: { checked: 5, changed: 0 }, measureLengths: { checked: 2, changed: 0 },
    }, issues: [],
  }] });
});

test("um ornamento deslocado é detectado mesmo quando as contagens coincidem", () => {
  const { report } = readXml(score(measure(attributes + rest) + measure(moved, 2)));
  expect(report.source).toEqual(report.result);
  expect(report.losses).toEqual([]);
  expect(report).toMatchObject({ parts: [{
    checks: { anchors: { checked: 3, changed: 1 }, pitches: { checked: 2, changed: 0 } },
    issues: [{ kind: "anchors", measure: 2, staff: 1, voice: 1, source: "0/1", result: "1/4" }],
  }] });
  expect(report.warnings.join(" ")).toMatch(/c\. 2.*âncora/i);
});

test("completar um compasso curto não altera silenciosamente a duração da origem", () => {
  const { report } = readXml(score(measure(attributes + rest.replace("24", "6"))));
  expect(report).toMatchObject({ parts: [{
    checks: { durations: { checked: 1, changed: 0 }, measureLengths: { checked: 1, changed: 1 } },
    issues: [{ kind: "measureLengths", measure: 1, source: "1/4", result: "1/1" }],
  }] });
});

test("localiza a indicação sem apoio e o ornamento final cuja altura saiu da cópia", () => {
  const direction = "<direction><direction-type><dynamics><p/></dynamics></direction-type>" +
    "<offset>6</offset></direction>";
  const { report } = readXml(score(measure(attributes + direction + rest + "<note><grace/>" + head + "</note>")));
  expect(report).toMatchObject({ parts: [{
    source: { dynamics: 1, grace: 1 }, result: { dynamics: 0, grace: 0 },
    checks: { directions: { checked: 1, changed: 1 }, pitches: { checked: 1, changed: 1 } },
  }] });
  expect(report.losses.join(" ")).toMatch(/ornamento/i);
});

test("o relatório limita amostras, mas conserva todas as contagens de diferenças", () => {
  const bars = Array.from({ length: 40 }, (_, i) => measure((i ? "" : attributes) + moved, i + 1)).join("");
  const { report } = readXml(score(bars));
  const parts = Reflect.get(report, "parts");
  expect(parts).toHaveLength(1);
  expect(parts[0].checks.anchors.changed).toBe(40);
  expect(parts[0].issues).toHaveLength(16);
  expect(parts[0].omitted).toBe(24);
});
