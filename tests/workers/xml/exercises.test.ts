import { strFromU8 } from "fflate";
import { expect, test } from "vitest";
import { timing } from "../../../src/core/play/timeline";
import { partView } from "../../../src/layout/part";
import { createScore } from "../../../src/web/music";
import { writeXml, writeXmlBlocks } from "../../../src/workers/export/xml";
import { XmlError } from "../../../src/workers/import/xml-nodes";
import { readXml } from "../../../src/workers/import/xml";
import { attributes, measure, rest, score } from "./samples";

const print = (kind: string) => '<print new-' + kind + '="yes"/>';
const source = score(measure(attributes + rest) + measure(print("system") + rest, 2) +
  measure(print("page") + rest, 3));

test("SM-20 · uma mudança de sistema ou página não cria uma pausa de exercício na partitura", () => {
  const { project } = readXml(source);
  const [a, b, c] = project.score.parts[0]!.measures;
  expect(project.layouts.breaks).toEqual([a!.id]);
  expect(project.layouts.overrides).toContainEqual({ systemBreaks: [b!.id], pageBreaks: [c!.id] });
  expect(timing(project).ticks).toBe(3 * 4 * 960);
});

test("SM-20 · duas quebras de tipos diferentes viajam de forma independente pelo MXL", () => {
  const { project } = readXml(source);
  const [a, b, c] = project.score.parts[0]!.measures;
  project.layouts.breaks = [a!.id];
  project.layouts.overrides = [{ systemBreaks: [b!.id], pageBreaks: [c!.id] }];
  const xml = strFromU8(writeXml(project).bytes);
  expect(xml).toContain(print("system"));
  expect(xml).toContain(print("page"));
  const reopened = readXml(writeXml(project, "mxl").bytes).project;
  const [first, second, third] = reopened.score.parts[0]!.measures;
  expect(reopened.layouts.breaks).toEqual([first!.id]);
  expect(reopened.layouts.overrides).toContainEqual({ systemBreaks: [second!.id], pageBreaks: [third!.id] });
});

test("na grade as quebras ficam alinhadas e a parte avulsa conserva sua própria distribuição", () => {
  const p = createScore("Controle", ["clarinet", "piano"], 3);
  const [first, second] = p.score.parts;
  p.layouts.overrides = [
    { systemBreaks: [first!.measures[1]!.id] },
    { partId: second!.id, pageBreaks: [second!.measures[2]!.id] },
  ];
  const full = writeXml(p);
  const xml = strFromU8(full.bytes);
  expect(xml.split(print("system"))).toHaveLength(3);
  expect(xml).not.toContain(print("page"));
  expect(full.warnings.join(" ")).toMatch(/diagramação/i);
  const isolated = partView(p, second!.id);
  const output = strFromU8(writeXml(isolated).bytes);
  expect(output).toContain(print("page"));
  expect(output).not.toContain(print("system"));
  const again = readXml(full.bytes).project;
  const next = again.score.parts[1]!;
  expect(again.layouts.overrides).toContainEqual({ partId: next.id, systemBreaks: [next.measures[1]!.id] });
});

test("o XML da folha avisa quando as divisões de exercício viram apenas quebras gráficas", () => {
  const p = createScore("Folha", "clarinet", 2);
  p.layouts.breaks.push(p.score.parts[0]!.measures[1]!.id);
  expect(writeXml(p).warnings.join(" ")).toMatch(/exercício.*pausa/i);
});

test.each(["musicxml","mxl"] as const)("SM-49 · localiza a falha no exercício correto da folha em %s", format => {
  const first = createScore("Folha", "synth-bass", 1);
  const second = structuredClone(first);
  second.score.parts[0]!.measures[0]!.voices[0]!.events = [
    {id:"grave", kind:"note", midi:0, start:[0,1], duration:[1,1]},
  ];
  const original = structuredClone(second);
  let failure: unknown;
  try { writeXmlBlocks([first,second],format); } catch (error) { failure = error; }
  expect(failure).toBeInstanceOf(XmlError);
  expect(failure).toMatchObject({
    status:422,
    message:expect.stringContaining("Exercício 2 · Baixo sintetizado, c. 1, pauta 1, voz 1 — MIDI 0"),
  });
  expect(second).toEqual(original);
});
