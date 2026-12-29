/** Retângulos em pixels CSS, já transformados pelo zoom do desenho. */
export type Head = {
  eventId: string;
  left: number;
  top: number;
  width: number;
  height: number;
};

function valid(head: Head) {
  return [head.left, head.top, head.width, head.height].every(Number.isFinite)
    && head.width > 0 && head.height > 0;
}

/** Resultados ambíguos devem ser tratados pela seleção, sem escolher uma voz ao acaso. */
export function hitTest(heads: readonly Head[], x: number, y: number): string | undefined {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined;
  let found: string | undefined;
  for (const head of heads) {
    if (!valid(head) || x < head.left || x >= head.left + head.width ||
        y < head.top || y >= head.top + head.height) continue;
    if (found !== undefined) return undefined;
    found = head.eventId;
  }
  return found;
}

/** Nesta prova cada evento representa uma única cabeça. Acordes exigem um índice por altura. */
export function auditHeads(expected: readonly string[], heads: readonly Head[]): string[] {
  const missing = new Set(expected);
  const wrong = new Set<string>();
  for (const head of heads) {
    const unique = missing.delete(head.eventId);
    const center = hitTest(heads, head.left + head.width / 2, head.top + head.height / 2);
    if (!unique || !valid(head) || center !== head.eventId) wrong.add(head.eventId);
  }
  return [...wrong, ...missing];
}
