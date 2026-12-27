import { expect, test } from "vitest";
import ensemble from "../fixtures/ensemble.json";
import { auditHeads, hitTest } from "../../src/layout/probe";

const bounds = { left: 2, top: 3, width: 12, height: 10 };
const first = { ...bounds, eventId: "n0" };
const second = { ...bounds, left: 18, eventId: "n1" };
const ids = ensemble.score.parts.flatMap(p => p.measures.flatMap(m =>
  m.voices.flatMap(v => v.events.map(e => e.id))));

test("SM-07: 100% e 200% preservam a referência musical das seis partes", () => {
  for (const zoom of [1, 2]) {
    const heads = ids.map((eventId, i) => ({
      eventId, left: i * 20 * zoom, top: 3 * zoom, width: 12 * zoom, height: 10 * zoom,
    }));
    expect(auditHeads(ids, heads)).toEqual([]);
    expect(hitTest(heads, 26 * zoom, 8 * zoom)).toBe("n1");
  }
});

test("sinaliza colisões, duplicatas e ausências em vez de adivinhar a nota", () => {
  const overlap = { ...second, left: 3 };
  expect(hitTest([first, overlap], 8, 8)).toBeUndefined();
  expect(auditHeads(["n0", "n1"], [first, overlap])).toContain("n0");
  expect(auditHeads(["n0", "n1"], [first, first])).toContain("n1");
  expect(auditHeads(["n0"], [first, second])).toContain("n1");
  expect(auditHeads(["n0"], [{ ...first, width: 0 }])).toContain("n0");
});

test("não resolve coordenadas ausentes como uma seleção válida", () => {
  expect(hitTest([first], Number.NaN, 7)).toBeUndefined();
});
