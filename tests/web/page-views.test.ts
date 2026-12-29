import { afterEach, expect, test, vi } from "vitest";
import * as layout from "../../src/layout/part";
import { createScore } from "../../src/web/music";
import { pageViews } from "../../src/web/pageViews";

afterEach(() => { vi.restoreAllMocks(); });

test("SM-58 · a edição de quatro colunas reutiliza a prova da revisão", () => {
  const score = createScore("Grade", ["flute", "clarinet"], 8);
  const proof = vi.spyOn(layout, "proofPlan");
  const screen = vi.spyOn(layout, "pagePlan");
  const views = pageViews(score);
  const rows = views.editor(4);
  expect(rows.flat()).toHaveLength(2);
  expect(views.proof()).toBe(rows);
  expect(views.proof()).toBe(rows);
  expect(proof).toHaveBeenCalledOnce();
  expect(screen).not.toHaveBeenCalled();
});
