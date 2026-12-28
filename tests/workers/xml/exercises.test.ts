import { strFromU8 } from "fflate";
import { expect, test } from "vitest";
import { timing } from "../../../src/core/play/timeline";
import { writeXml } from "../../../src/workers/export/xml";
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
