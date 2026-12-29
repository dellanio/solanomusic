import { expect, test } from "vitest";
import { writeXml } from "../../../src/workers/export/xml";
import { readXml } from "../../../src/workers/import/xml";
import { drums } from "../xml/controls";
import { attributes, bundle, measure, rest, score } from "../xml/samples";
import { drumMap } from "./review-drums";

test.each(["known", "reused"] as const)("SM-47 · a ambiguidade %s perde o vínculo gráfico, mantendo o som e sua pauta", mode => {
  const midi = mode === "known" ? 42 : 38;
  for (const bytes of [drumMap(mode), bundle(drumMap(mode))]) {
    const { report } = readXml(bytes);
    expect(report).toMatchObject({
      source: { percussion: 2 }, result: { percussion: 2 }, losses: [],
      parts: [{
        checks: { pitches: { checked: 2, changed: 0 }, links: { changed: 1 } },
        issues: [{ kind: "links", field: "hits", measure: 2, staff: 2, voice: 1, source: "2", result: "1" }],
        measures: [{ differences: 0 }, {
          differences: 1, notices: [expect.stringMatching(/mapa/i)],
          percussionMap: [
            { staff: 2, voice: 1, name: "Caixa", midi: 38, result: 38, count: 1, linked: true, line: 3, head: "normal" },
            { staff: 2, voice: 1, name: "Chimbal", midi, result: midi, count: 1, linked: false },
          ],
        }],
      }],
    });
  }
});

test("SM-47 · conferir também a apojatura de percussão na tecla correspondente", () => {
  const { report } = readXml(writeXml(drums(), "mxl").bytes);
  expect(report.parts[0]).toMatchObject({ issues: [], measures: [{
    differences: 0,
    percussionMap: expect.arrayContaining([expect.objectContaining({ midi: 42, result: 42, count: 2, linked: true })]),
  }] });
});

test("SM-47 · uma barra com aviso de execução permanece localizável ainda que todas as contagens coincidam", () => {
  const { report } = readXml(score(measure(attributes + rest) +
    measure(rest.replace("<note>", '<note attack="2">'), 2)));
  expect(report.source).toEqual(report.result);
  expect(report.parts[0]).toMatchObject({
    measures: [{ differences: 0 }, { differences: 0, notices: [expect.stringMatching(/ataque/i)] }],
  });
});

test("SM-46 · quando o arquivo não identifica o som, bloquear a cópia e indicar a barra exata", () => {
  const original = drumMap("missing");
  expect(() => readXml(original)).toThrow(expect.objectContaining({ status: 422, message: expect.stringMatching(/c\. 2.*destino MIDI/i) }));
  expect(original).toEqual(drumMap("missing"));
});

test("SM-47 · a amostra de avisos de uma barra não depende da cota global", () => {
  const warned = rest.replace("<note>", '<note attack="2">');
  const bars = Array.from({ length: 145 }, (_, i) => measure((i ? "" : attributes) + warned, i + 1));
  const { report } = readXml(score(bars.join("")));
  expect(report.warnings).toHaveLength(129);
  expect(report.parts[0]!.measures[144]).toMatchObject({ notices: [expect.stringMatching(/ataque/i)] });
});
