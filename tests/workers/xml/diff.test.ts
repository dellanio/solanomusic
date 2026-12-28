import { expect, it } from "vitest";
import { diff } from "../../../src/workers/import/diff";
import { readXml } from "../../../src/workers/import/xml";
import { attributes, measure, plain, rest, score } from "./samples";

it("zero cifras no arquivo não confirma perda por si só, e a origem permanece intacta", () => {
  const copy = plain.slice();
  const { report } = readXml(plain);
  expect(report.source.chords).toBe(0);
  expect(report.result.chords).toBe(0);
  expect(report.losses).toEqual([]);
  const withReference = readXml(plain, { chords: 3 });
  expect(withReference.report.losses.join(" ")).toMatch(/cifra/i);
  expect(withReference.report.losses.join(" ")).toContain("3");
  expect(plain).toEqual(copy);
});

it("distingue a diferença na conversão de uma ausência já presente na origem", () => {
  const counts = {
    notes: 9, voices: 1, parts: 1, measures: 2, rests: 0, lyrics: 4, chords: 0,
    dynamics: 2, ties: 1, tabs: 0, percussion: 0, grace: 0,
  };
  const report = diff(counts, { ...counts, lyrics: 3 }, { chords: 2 });
  expect(report.losses).toHaveLength(2);
  expect(report.losses.join(" ")).toMatch(/letra/i);
  expect(report.losses.join(" ")).toMatch(/cifra/i);
});

it("localiza uma cifra sem nota de apoio e um símbolo incompatível", () => {
  const bad = "<harmony><root><root-step>G</root-step></root><kind>minor</kind></harmony>" +
    "<direction><direction-type><pedal type=\"start\"/></direction-type></direction>" + rest;
  const { report } = readXml(score(measure(attributes + rest) + measure(bad, 2)));
  expect(report.source.chords).toBe(1);
  expect(report.result.chords).toBe(0);
  expect(report.losses.join(" ")).toMatch(/cifra/i);
  expect(report.warnings.join(" ")).toMatch(/c\. 2.*pedal/i);
});
