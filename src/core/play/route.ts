import type { Project } from "../archive";
import { measureLabel } from "../measure-number";
import { mapStaffs, type Measure, type Score } from "../model";
import { compare, type Fraction } from "../time";
import { quarter, quarterRate } from "./tempo";

type Part = Score["parts"][number] & { staves?: { measures: Measure[] }[] | undefined };
type Bar = {
  meter: Fraction;
  duration: Fraction;
  bpm: number;
  tempo: number | undefined;
  unit: Fraction;
  tempoTo: number | undefined;
  signs: Set<string>;
  groups: number[] | undefined;
};

export function staffMeasures(part: Part): Measure[][] {
  return [part.measures, ...(part.staves ?? []).map(staff => staff.measures)];
}

export class RouteIssue extends Error {
  constructor(readonly index: number, readonly reason: string, label = String(index + 1)) {
    super("Compasso " + label + " — " + reason);
  }
}

function invalid(i: number, reason: string): never {
  throw new RouteIssue(i, reason);
}

/** Converter o índice local uma única vez. O botão de navegação usa a
 * posição global mesmo se outro exercício tiver o mesmo número impresso. */
function reportIssue(error: unknown, score: Score, first: number): never {
  if (!(error instanceof RouteIssue)) throw error;
  const index = first + error.index;
  const bars = score.parts[0]?.measures;
  throw new RouteIssue(index, error.reason, bars?.[index] ? measureLabel(bars, index) : undefined);
}

// Mesmo uma pauta silenciada participa da forma e do relógio da obra.
function writtenBars(score: Score, initial: number, unit: Fraction = quarter): Bar[] {
  let bpm = quarterRate(initial, unit);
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
    let tempoTo: number | undefined;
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
        const next = m.tempoUnit ?? quarter;
        let rate: number;
        try { rate = quarterRate(m.bpm, next); }
        catch { return invalid(i, "andamento ou unidade inválida."); }
        if (tempo !== undefined && (tempo !== rate || compare(unit, next))) {
          invalid(i, "andamentos conflitantes entre pautas.");
        }
        unit = next;
        tempo = rate;
      } else if (m.tempoUnit) invalid(i, "a unidade de andamento precisa de um valor inicial.");
      if (m.tempoTo !== undefined) {
        if (tempoTo !== undefined && tempoTo !== m.tempoTo) invalid(i, "andamentos finais conflitantes entre pautas.");
        tempoTo = m.tempoTo;
      }
      if (m.bar) signs.add(m.bar);
      for (const voice of m.voices) {
        for (const event of voice.events) {
          for (const mark of event.marks ?? []) signs.add(mark);
        }
      }
    }
    const start = tempo ?? bpm;
    try { bpm = tempoTo === undefined ? start : quarterRate(tempoTo, unit); }
    catch { return invalid(i, "andamento final inválido."); }
    return { meter, duration, bpm: start, tempo, unit, tempoTo, signs, groups };
  });
}

/** Associa cada fim ao seu início, inclusive quando há ritornelos aninhados. */
function repeats(bars: Bar[]) {
  const open: { begin: number; first?: number }[] = [];
  const startAt = new Map<number, number>();
  const skipAt = new Map<number, number>();
  let implicit = 0;
  for (const [i, { signs }] of bars.entries()) {
    if (signs.has("volta1") && signs.has("volta2")) invalid(i, "as duas casas começam no mesmo compasso.");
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
  function inFirstEnding(index: number) {
    for (const [first, last] of endings) if (first <= index && index <= last) return true;
    return false;
  }
  const jumps = [...positions("dc"), ...positions("ds")];
  if (jumps.length > 1) invalid(jumps[1]!, "mais de um retorno D.C. ou D.S.");
  const jump = jumps[0];
  let back = 0;
  if (jump !== undefined) {
    if (bars[jump]!.signs.has("ds")) {
      const segnos = positions("segno");
      if (segnos.length !== 1 || segnos[0]! >= jump) invalid(jump, "indique um único Segno anterior ao D.S.");
      back = segnos[0]!;
      if (inFirstEnding(back)) {
        invalid(back, "o Segno está na primeira casa, omitida na volta. Mova-o para um compasso alcançável pelo D.S.");
      }
    } else if (jump === 0) invalid(jump, "D.C. sem trecho anterior.");
  }
  const codas = positions("coda");
  const transfers = positions("toCoda");
  if (transfers.length > 1) invalid(transfers[1]!, "mais de um salto para a Coda.");
  for (const at of transfers) {
    if (bars[at]!.signs.has("fine")) invalid(at, "Fine e salto para a Coda no mesmo ponto.");
    if (jump !== undefined && (at < back || at > jump)) invalid(at, "salto para a Coda fora do trecho de retorno.");
    if (codas.length !== 1 || codas[0]! <= at) invalid(at, "indique uma única Coda após o salto.");
    if (jump !== undefined && inFirstEnding(codas[0]!)) {
      invalid(codas[0]!, "a Coda está na primeira casa, omitida na volta. Indique um destino fora dessa casa.");
    }
  }

  const result: number[] = [];
  const secondPass = new Set<number>();
  let returned = false;
  let transferred = false;
  let stoppedAtFine = false;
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
      stoppedAtFine = true;
      break;
    } else if ((returned || jump === undefined) && signs.has("toCoda")) {
      transferred = true;
      i = codas[0]!;
    } else {
      i++;
    }
  }
  // Um sinal visível pode não ter sido executado. A barra de repetição tem
  // precedência na primeira visita e o retorno pula a primeira casa inteira.
  if (jump !== undefined && !returned) {
    const mark = bars[jump]!.signs.has("ds") ? "D.S." : "D.C.";
    invalid(jump, "o ritornelo impede o salto " + mark + " na primeira casa. Mova-o para um compasso da segunda passagem.");
  }
  const transfer = transfers[0];
  if (transfer !== undefined && !transferred) {
    invalid(transfer, inFirstEnding(transfer)
      ? "o salto para a Coda fica na primeira casa, omitida na volta. Mova o sinal para o trecho de retorno."
      : "a execução termina antes do salto para a Coda. Confira a posição do Fine e do salto.");
  }
  if (!stoppedAtFine) {
    const fine = bars.findIndex(bar => bar.signs.has("fine"));
    if (fine >= 0) invalid(fine, "o Fine não encerra este percurso. Mova o sinal para um compasso tocado na passagem final.");
  }
  return result;
}

/** Índices de compasso a partir de zero, na ordem a apresentar ao músico. */
export function expandRoute(score: Score, limit = 16384): number[] {
  if (!Number.isSafeInteger(limit) || limit < 1) throw new RangeError("Limite de execução inválido.");
  try { return ordered(writtenBars(score, 96), limit); }
  catch (error) { return reportIssue(error, score, 0); }
}

/** Só as visitas que ainda contribuem para o estado da entrada. Uma volta
 * restaura o que valia ao entrar no destino. Um salto adiante não acrescenta
 * os compassos pulados. Cada índice entra e sai da pilha no máximo por visita. */
function contextBefore(order: number[], from: number) {
  const path: number[] = [];
  for (let i = 0; i < from; i++) {
    const index = order[i]!;
    while (path.length && path.at(-1)! >= index) path.pop();
    path.push(index);
  }
  return path;
}

export function performanceBars(
  score: Score, bpm: number, start: number, linear: boolean, endMeasure?: number, initialUnit: Fraction = quarter,
) {
  try { return localBars(score, bpm, start, linear, endMeasure, initialUnit); }
  catch (error) { return reportIssue(error, score, 0); }
}

function localBars(
  score: Score, bpm: number, start: number, linear: boolean, endMeasure?: number, initialUnit: Fraction = quarter,
) {
  const bars = writtenBars(score, bpm, initialUnit);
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
  const played = new Map<number, { bpm: number; unit: Fraction }>();
  let unit = initialUnit;
  const context = contextBefore(indices, from);
  function enter(index: number) {
    const bar = bars[index]!;
    if (previous < 0 || index <= previous) {
      const prior = played.get(index);
      bpm = prior?.bpm ?? bar.bpm;
      unit = prior?.unit ?? bar.unit;
    } else if (bar.tempo !== undefined) {
      bpm = bar.tempo;
      unit = bar.unit;
    }
    const initial = { bpm, unit };
    played.set(index, initial);
    previous = index;
    const stop = bar.tempoTo === undefined ? undefined : quarterRate(bar.tempoTo, unit);
    if (stop !== undefined) bpm = stop;
    return { ...initial, tempoTo: stop };
  }
  // Restaurar andamento e unidade sem avançar o relógio nem emitir ataques.
  for (const index of context) enter(index);
  return selected.map((index, i) => ({
    index, ...bars[index]!, ...enter(index), contextBars: i === 0 ? context : undefined,
  }));
}

// O primeiro compasso inicia um bloco mesmo nos projetos que omitem a
// referência inicial. Quebras de página e de sistema pertencem à vista.
function blocks(score: Score, breaks: readonly string[]) {
  const starts = new Set(breaks);
  const main = score.parts[0]!.measures;
  const indices = main.flatMap((m, i) => !i || starts.has(m.id) ? [i] : []);
  return indices.map((first, block) => ({ block, first, stop: indices[block + 1] ?? main.length }));
}

function blockScore(score: Score, first: number, stop: number): Score {
  if (!first && stop === score.parts[0]!.measures.length) return score;
  return { ...score, parts: mapStaffs(score, staff => staff.measures.slice(first, stop)) };
}

/** A forma e o andamento são locais. Eventos, cursor e avisos mantêm as
 * referências da grade. Um exercício fora do trecho nem precisa expandir. */
export function playbackRoute(p: Project, start: number, linear: boolean, endMeasure?: number) {
  const { score, layouts } = p;
  const count = score.parts[0]!.measures.length;
  if (!Number.isInteger(start) || start < 0 || start >= count) {
    throw new RangeError("Escolha um compasso válido para começar.");
  }
  if (endMeasure !== undefined && (!Number.isInteger(endMeasure) || endMeasure < start || endMeasure >= count)) {
    throw new RangeError("Escolha um compasso final válido para o trecho.");
  }
  let size = 0;
  return blocks(score, layouts.breaks).flatMap(({ block, first, stop }) => {
    if (stop <= start || (endMeasure !== undefined && first > endMeasure)) return [];
    const localStart = Math.max(0, start - first);
    const localEnd = endMeasure !== undefined && endMeasure < stop ? endMeasure - first : undefined;
    try {
      const bars = localBars(blockScore(score, first, stop), layouts.bpm ?? 96,
        localStart, linear, localEnd, layouts.tempoUnit);
      return bars.map(bar => {
        if (++size > 16384) invalid(bar.index, "limite de execução excedido. Revise as repetições.");
        const contextBars = bar.contextBars?.map(index => first + index);
        return { ...bar, index: first + bar.index, block, first, contextBars };
      });
    } catch (error) {
      return reportIssue(error, score, first);
    }
  });
}

export type EndingSpan = { number: 1 | 2; edge: "single" | "start" | "middle" | "end" };
/** A gravação precisa continuar utilizável enquanto o músico completa
 * um sinal. Uma forma ambígua não recebe extensões gráficas presumidas. */
export function endingSpans(score: Score, breaks: readonly string[] = []): Map<number, EndingSpan> {
  const spans = new Map<number, EndingSpan>();
  for (const { first, stop } of blocks(score, breaks)) {
    for (const [index, span] of blockEndings(blockScore(score, first, stop))) {
      spans.set(first + index, span);
    }
  }
  return spans;
}

function blockEndings(score: Score): Map<number, EndingSpan> {
  const spans = new Map<number, EndingSpan>();
  let bars: Bar[];
  let endings: Map<number, number>;
  try {
    bars = writtenBars(score, 96);
    endings = repeats(bars).endings;
  } catch (error) {
    if (!(error instanceof RouteIssue)) throw error;
    return spans;
  }
  for (const [i, bar] of bars.entries()) {
    const end = endings.get(i);
    if (end !== undefined) {
      for (let j = i; j <= end; j++) {
        spans.set(j, { number: 1, edge: i === end ? "single" : j === i ? "start" : j === end ? "end" : "middle" });
      }
    } else if (bar.signs.has("volta2")) spans.set(i, { number: 2, edge: "single" });
  }
  return spans;
}
