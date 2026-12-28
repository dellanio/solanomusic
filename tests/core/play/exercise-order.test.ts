import { expect, test } from "vitest";
import { endingSpans } from "../../../src/core/play/route";
import { timing } from "../../../src/core/play/timeline";
import { example, signs } from "./sample";

test("uma casa incompleta fica restrita ao seu bloco e não oculta as outras casas da folha", () => {
  const { p, measures: m } = example(6);
  p.layouts.breaks = [m[0]!.id, m[2]!.id];
  signs(m[1]!, "volta1");
  signs(m[3]!, "volta1");
  m[4]!.bar = "repeatEnd";
  signs(m[5]!, "volta2");
  const spans: (score: typeof p.score, breaks: string[]) => ReturnType<typeof endingSpans> = endingSpans;
  expect([...spans(p.score, p.layouts.breaks)]).toEqual([
    [3, { number: 1, edge: "start" }], [4, { number: 1, edge: "end" }], [5, { number: 2, edge: "single" }],
  ]);
  expect(timing(p, 2, false, 5).bars.map(bar => bar.index)).toEqual([2, 3, 4, 2, 5]);
});

test("o Fine de um exercício não corta os seguintes nem interfere no D.C. deles", () => {
  const { p, measures: m } = example(6);
  p.layouts.breaks = [m[3]!.id];
  for (const from of [0, 3]) {
    signs(m[from + 1]!, "fine");
    signs(m[from + 2]!, "dc");
  }
  expect(timing(p).bars.map(bar => bar.index)).toEqual([0, 1, 2, 0, 1, 3, 4, 5, 3, 4]);
});

test("a contagem é global quando falta o destino no segundo exercício", () => {
  const { p, measures: m } = example(5);
  p.layouts.breaks = [m[2]!.id];
  signs(m[3]!, "toCoda");
  let issue: unknown;
  try { timing(p, 2); } catch (error) { issue = error; }
  expect(issue).toMatchObject({ index: 3 });
  expect((issue as Error).message).toMatch(/Compasso 4.*Coda/i);
});
