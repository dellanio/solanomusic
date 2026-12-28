import type { Measure, Score } from "../model";
import { compare, type Fraction } from "../time";

type Part = Score["parts"][number] & { staves?: { measures: Measure[] }[] | undefined };
type Bar = {
  meter: Fraction;
  duration: Fraction;
  bpm: number;
  tempo: number | undefined;
  signs: Set<string>;
  groups: number[] | undefined;
};

export function staffMeasures(part: Part): Measure[][] {
  return [part.measures, ...(part.staves ?? []).map(staff => staff.measures)];
}

function invalid(i: number, reason: string): never {
  throw new Error("Compasso " + (i + 1) + " — " + reason);
}

// Mesmo uma pauta silenciada participa da forma e do relógio da obra.
function writtenBars(score: Score, bpm: number): Bar[] {
  const staves = score.parts.flatMap(staffMeasures);
  const first = staves[0];
  if (!first?.length) throw new Error("Insira um compasso para ouvir.");
  for (const staff of staves) {
    if (staff.length !== first.length) {
      invalid(Math.min(first.length, staff.length), "faltam compassos em uma das pautas.");
    }
  }
  return first.map((reference, i) => {
    const meter = reference.meter;
    const duration = reference.pickup ?? meter;
    const signs = new Set<string>();
    let tempo: number | undefined;
    let groups: number[] | undefined;
    for (const staff of staves) {
      const m: Measure & { groups?: number[] | undefined } = staff[i]!;
      if (meter[0] !== m.meter[0] || meter[1] !== m.meter[1] || compare(duration, m.pickup ?? m.meter)) {
        invalid(i, "duração ou fórmula divergente entre pautas.");
      }
      if (m.groups !== undefined) {
        const values = m.groups;
        if (!values.length || values.some(n => !Number.isSafeInteger(n) || n <= 0) ||
            values.reduce((sum, n) => sum + n, 0) !== meter[0]) {
          invalid(i, "o agrupamento deve preencher o compasso com valores inteiros positivos.");
        }
        if (groups && (groups.length !== values.length || groups.some((n, j) => n !== values[j])))
          invalid(i, "agrupamentos conflitantes entre pautas.");
        groups = values;
      }
      if (m.bpm !== undefined) {
        if (tempo !== undefined && tempo !== m.bpm) invalid(i, "andamentos conflitantes entre pautas.");
        tempo = m.bpm;
      }
      if (m.bar) signs.add(m.bar);
      for (const voice of m.voices) {
        for (const event of voice.events) {
          for (const mark of event.marks ?? []) signs.add(mark);
        }
      }
    }
    bpm = tempo ?? bpm;
    if (!Number.isInteger(bpm) || bpm < 20 || bpm > 320) invalid(i, "andamento fora de 20 a 320 bpm.");
    return { meter, duration, bpm, tempo, signs, groups };
  });
}

/** Associa cada fim ao seu início, inclusive quando há ritornelos aninhados. */
function repeats(bars: Bar[]) {
  const open: { begin: number; first?: number }[] = [];
  const startAt = new Map<number, number>();
  const skipAt = new Map<number, number>();
  let implicit = 0;
  for (const [i, { signs }] of bars.entries()) {
    if (signs.has("repeatStart")) open.push({ begin: i });
    if (signs.has("volta2") && !skipAt.has(i - 1)) invalid(i, "segunda casa sem primeira casa.");
    if (signs.has("volta1")) {
      if (!open.length) open.push({ begin: implicit });
      const section = open.at(-1)!;
      if (section.first !== undefined) invalid(i, "primeira casa duplicada.");
      section.first = i;
    }
    if (signs.has("repeatEnd") || signs.has("repeatBoth")) {
      const section = open.pop();
      startAt.set(i, section?.begin ?? implicit);
      if (section?.first !== undefined) skipAt.set(i, section.first);
      implicit = i + 1;
      // Dentro de uma seção maior, a abertura direita da barra dupla
      // deve ocupar seu próprio nível, antes do retorno externo.
      const next = bars[implicit];
      if (signs.has("repeatBoth") && open.length && next && !next.signs.has("repeatStart")) {
        open.push({ begin: implicit });
      }
    }
  }
  if (open.length) invalid(open.at(-1)!.begin, "falta a barra de fim de repetição.");
  const endings = new Map<number, number>();
  for (const [end, first] of skipAt) endings.set(first, end);
  return { startAt, endings };
}

function ordered(bars: Bar[], limit: number): number[] {
  const { startAt, endings } = repeats(bars);
  const positions = (key: string) => bars.flatMap((b, i) => b.signs.has(key) ? [i] : []);
  const jumps = [...positions("dc"), ...positions("ds")];
  if (jumps.length > 1) invalid(jumps[1]!, "mais de um retorno D.C. ou D.S.");
  const jump = jumps[0];
  let back = 0;
  if (jump !== undefined) {
    if (bars[jump]!.signs.has("ds")) {
      const segnos = positions("segno");
      if (segnos.length !== 1 || segnos[0]! >= jump) invalid(jump, "indique um único Segno anterior ao D.S.");
      back = segnos[0]!;
    } else if (jump === 0) invalid(jump, "D.C. sem trecho anterior.");
  }
  const codas = positions("coda");
  for (const at of positions("toCoda")) {
    if (codas.length !== 1 || codas[0]! <= at) invalid(at, "indique uma única Coda após o salto.");
  }

  const result: number[] = [];
  const secondPass = new Set<number>();
  let returned = false;
  let i = 0;
  while (i < bars.length) {
    const end = endings.get(i);
    if (end !== undefined && (returned || secondPass.has(end))) {
      secondPass.delete(end);
      i = end + 1;
      continue;
    }
    if (result.length >= limit) invalid(i, "limite de execução excedido. Revise as repetições.");
    result.push(i);
    const { signs } = bars[i]!;
    const begin = startAt.get(i);
    // No retorno D.C./D.S., segue-se a segunda casa, sem novos ritornelos.
    if (!returned && begin !== undefined && !secondPass.delete(i)) {
      secondPass.add(i);
      i = begin;
    } else if (!returned && i === jump) {
      returned = true;
      i = back;
    } else if ((returned || jump === undefined) && signs.has("fine")) {
      break;
    } else if ((returned || jump === undefined) && signs.has("toCoda")) {
      i = codas[0]!;
    } else {
      i++;
    }
  }
  return result;
}

/** Índices de compasso a partir de zero, na ordem a apresentar ao músico. */
export function expandRoute(score: Score, limit = 16384): number[] {
  if (!Number.isSafeInteger(limit) || limit < 1) throw new RangeError("Limite de execução inválido.");
  return ordered(writtenBars(score, 96), limit);
}

export function performanceBars(
  score: Score, bpm: number, start: number, linear: boolean, endMeasure?: number,
) {
  const bars = writtenBars(score, bpm);
  if (!Number.isInteger(start) || start < 0 || start >= bars.length) {
    throw new RangeError("Escolha um compasso válido para começar.");
  }
  if (endMeasure !== undefined && (!Number.isInteger(endMeasure) || endMeasure < start || endMeasure >= bars.length)) {
    throw new RangeError("Escolha um compasso final válido para o trecho.");
  }
  const indices = linear ? bars.map((_, i) => i) : ordered(bars, 16384);
  const from = indices.indexOf(start);
  if (from < 0) invalid(start, "fora da ordem de execução. Escolha a execução linear.");
  // Limites inclusivos. Não se conectam trechos separados por um salto
  // para fora da seleção, mesmo que a rota volte a entrar mais tarde.
  const selected = indices.slice(from);
  if (endMeasure !== undefined) {
    const exit = selected.findIndex(i => i < start || i > endMeasure);
    if (exit >= 0) selected.length = exit;
    if (!selected.includes(endMeasure)) {
      invalid(endMeasure, "o salto sai do trecho antes do fim. Escolha a execução linear.");
    }
  }
  let previous = -1;
  const played = new Map<number, number>();
  return selected.map(index => {
    const bar = bars[index]!;
    if (previous < 0 || index <= previous) bpm = played.get(index) ?? bar.bpm;
    else bpm = bar.tempo ?? bpm;
    played.set(index, bpm);
    previous = index;
    return { index, ...bar, bpm };
  });
}

export type EndingSpan = { number: 1 | 2; edge: "single" | "start" | "middle" | "end" };
export function endingSpans(_score: Score): Map<number, EndingSpan> {
  return new Map();
}
