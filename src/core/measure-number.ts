import type { Measure } from "./model";

/** A posição de edição continua sendo o índice. A referência é apenas gráfica. */
export function measureNumber(bars: readonly Measure[], index: number): number {
  if (!Number.isInteger(index) || !bars[index]) throw new RangeError("Posição de compasso inválida.");
  for (let i = index; i >= 0; i--) {
    const reference = bars[i]!.startNumber;
    if (reference !== undefined) return reference + index - i;
  }
  return index + 1;
}

/** A grade aceita posições desde 1, mesmo com reinícios de numeração na folha. */
export function measureLabel(bars: readonly Measure[], index: number) {
  const printed = measureNumber(bars, index);
  const position = index + 1;
  return printed === position ? String(printed) : printed + " (posição " + position + ")";
}
