/** Fração de semibreve. Tuplas viajam no JSON sem conversão decimal. */
export type Fraction = readonly [numerator: number, denominator: number];

function check([n, d]: Fraction) {
  if (!Number.isSafeInteger(n) || n < 0 || !Number.isSafeInteger(d) || d <= 0) {
    throw new RangeError("Fração de tempo inválida.");
  }
}

function reduce(n: bigint, d: bigint): Fraction {
  if (n < 0n) throw new RangeError("Duração negativa.");
  let a = n;
  let b = d;
  while (b !== 0n) [a, b] = [b, a % b];
  const value: Fraction = [Number(n / a), Number(d / a)];
  check(value);
  return value;
}

export function fraction(n: number, d: number): Fraction {
  check([n, d]);
  return reduce(BigInt(n), BigInt(d));
}

function combine(left: Fraction, right: Fraction, sign: bigint): Fraction {
  check(left);
  check(right);
  const [a, b] = left;
  const [c, d] = right;
  return reduce(BigInt(a) * BigInt(d) + sign * BigInt(b) * BigInt(c), BigInt(b) * BigInt(d));
}

export function sum(values: readonly Fraction[]): Fraction {
  return values.reduce<Fraction>((total, value) => combine(total, value, 1n), [0, 1]);
}

export function subtract(left: Fraction, right: Fraction): Fraction {
  return combine(left, right, -1n);
}

export function compare(left: Fraction, right: Fraction) {
  check(left);
  check(right);
  const delta = BigInt(left[0]) * BigInt(right[1]) - BigInt(right[0]) * BigInt(left[1]);
  return delta === 0n ? 0 : delta > 0n ? 1 : -1;
}
