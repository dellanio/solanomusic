import type { Fraction } from "../time";

export const quarter: Fraction = [1, 4];
export const tempoUnits = [
  { value: [1, 1], name: "Semibreve", xml: "whole" },
  { value: [3, 4], name: "Mínima pontuada", xml: "half" },
  { value: [1, 2], name: "Mínima", xml: "half" },
  { value: [3, 8], name: "Semínima pontuada", xml: "quarter" },
  { value: quarter, name: "Semínima", xml: "quarter" },
  { value: [3, 16], name: "Colcheia pontuada", xml: "eighth" },
  { value: [1, 8], name: "Colcheia", xml: "eighth" },
  { value: [1, 16], name: "Semicolcheia", xml: "16th" },
] as const;

export function unitFrom(value: string) {
  const found = tempoUnits.find(item => item.value.join("/") === value);
  if (!found) throw new Error("Unidade de andamento inválida.");
  return found.value;
}

/** O relógio do MIDI e o áudio compartilham semínimas por minuto. */
export function quarterRate(bpm: number, unit: Fraction = quarter) {
  if (!Number.isInteger(bpm) || bpm < 20 || bpm > 320) throw new Error("Andamento fora de 20 a 320 bpm.");
  const [n, d] = unitFrom(unit.join("/"));
  return bpm * 4 * n / d;
}

type Change = { at: number; bpm: number };

/** O SMF não descreve uma curva contínua. Nos dois caminhos, trocar de
 * velocidade nos pontos médios entre amostras, com os extremos explícitos.
 * Limitar amostras por obra para não multiplicar custos de ritornelos. */
export function appendTempo(tempos: Change[], at: number, end: number, bpm: number,
  target: number | undefined, budget: number) {
  function add(at: number, value: number) {
    const last = tempos.at(-1);
    if (last?.at === at) last.bpm = value;
    else if (last?.bpm !== value) tempos.push({ at, bpm: value });
  }
  add(at, bpm);
  if (!target || target === bpm || end <= at) return;
  const steps = Math.min(end - at, budget, 240);
  for (let i = 1; i <= steps; i++) {
    const tick = at + Math.round((i - 0.5) * (end - at) / steps);
    add(tick, i === steps ? target : bpm + (target - bpm) * i / steps);
  }
}
