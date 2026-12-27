/** Fração de semibreve. Tuplas viajam no JSON sem conversão decimal. */
export type Fraction = readonly [numerator: number, denominator: number];

function check([n, d]: Fraction) {
  if (!Number.isSafeInteger(n) || n < 0 || !Number.isSafeInteger(d) || d <= 0) {
    throw new RangeError("Fração de tempo inválida.");
  }
}

function reduce(n: bigint, d: bigint): [bigint, bigint] {
  if (n < 0n) throw new RangeError("Duração negativa.");
  let a = n;
  let b = d;
  while (b !== 0n) [a, b] = [b, a % b];
  return [n / a, d / a];
}

function checked([n, d]: [bigint, bigint]): Fraction {
  const value: Fraction = [Number(n), Number(d)];
  check(value);
  return value;
}

export function fraction(n: number, d: number): Fraction {
  check([n, d]);
  return checked(reduce(BigInt(n), BigInt(d)));
}

export function sum(values: readonly Fraction[]): Fraction {
  let n = 0n;
  let d = 1n;
  for (const value of values) {
    check(value);
    const [a, b] = value;
    [n, d] = reduce(n * BigInt(b) + d * BigInt(a), d * BigInt(b));
  }
  return checked([n, d]);
}

export function subtract(left: Fraction, right: Fraction): Fraction {
  check(left);
  check(right);
  const [a, b] = left;
  const [c, d] = right;
  return checked(reduce(BigInt(a) * BigInt(d) - BigInt(b) * BigInt(c), BigInt(b) * BigInt(d)));
}

export function compare(left: Fraction, right: Fraction) {
  check(left);
  check(right);
  const delta = BigInt(left[0]) * BigInt(right[1]) - BigInt(right[0]) * BigInt(left[1]);
  return delta === 0n ? 0 : delta > 0n ? 1 : -1;
}
