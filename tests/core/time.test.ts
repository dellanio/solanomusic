import { expect, test } from "vitest";
import { compare, fraction, subtract, sum } from "../../src/core/time";

test("SM-02: três terços de semínima somam exatamente uma semínima", () => {
  expect(sum([[1, 12], [1, 12], [1, 12]])).toEqual([1, 4]);
  expect(sum([])).toEqual([0, 1]);
});

test("rejeita entradas inválidas antes de calcular", () => {
  expect(() => sum([[1, 0]])).toThrow(RangeError);
  expect(() => fraction(0.5, 4)).toThrow(RangeError);
  expect(() => fraction(-1, 4)).toThrow(RangeError);
  expect(() => subtract([1, 4], [1, 2])).toThrow(RangeError);
});

test("compara e soma sem perder precisão nos produtos intermediários", () => {
  const n = Number.MAX_SAFE_INTEGER;
  expect(sum([[1, n], [n - 1, n]])).toEqual([1, 1]);
  expect(compare([n - 1, n], [n - 2, n - 1])).toBe(1);
  expect(() => sum([[n, 1], [1, 1]])).toThrow(RangeError);
});

test("só o resultado final da soma precisa caber em um número seguro", () => {
  const n = Number.MAX_SAFE_INTEGER;
  expect(sum([[1, n], [1, 2], [n - 1, n], [1, 2]])).toEqual([2, 1]);
});
