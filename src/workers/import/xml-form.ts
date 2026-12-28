import type { Measure } from "../../core/model";
import { quarter, quarterRate, tempoUnits } from "../../core/play/tempo";
import { compare, type Fraction } from "../../core/time";
import { all, child, value, type Node } from "./xml-nodes";
import { gradualPlayback, type Warn } from "./xml-values";

export const navigation = new Map([
  ["dc", { attr: "dacapo", label: "D.C.", token: "yes" }],
  ["ds", { attr: "dalsegno", label: "D.S.", token: "1" }],
  // Alguns leitores usam o mesmo conjunto de referências para Segno e Coda.
  ["toCoda", { attr: "tocoda", label: "al Coda", token: "2" }],
  ["fine", { attr: "fine", label: "Fine", token: "yes" }],
  ["segno", { attr: "segno", label: "", token: "1" }],
  ["coda", { attr: "coda", label: "", token: "2" }],
]);

export function readNavigation(sound: Node | undefined, warn: Warn) {
  const result: { mark: string; label: string }[] = [];
  if (!sound) return result;
  for (const item of sound.children) {
    if (item.name === "offset") continue;
    if (item.name === "midi-instrument" || item.name === "midi-device") {
      warn("Mudança local de timbre ou dispositivo MIDI. A cópia mantém o instrumento inicial.");
    } else warn("Indicação de execução sem equivalente — " + item.name + ".");
  }
  for (const [key, v] of Object.entries(sound.attrs)) {
    if (key === "tempo" || key === "id" || (key === "dacapo" && v === "no")) continue;
    const command = [...navigation].find(([, entry]) => entry.attr === key);
    if (!command || !v) {
      warn("Confira as instruções de execução.");
      continue;
    }
    const [mark, entry] = command;
    if (entry.token !== v) warn("Confira a referência de " + (entry.label || key) + " no salto.");
    result.push({ mark, label: entry.label });
  }
  return result;
}

function tempoOf(metronome: Node | undefined, sound: Node | undefined, warn: Warn) {
  const raw = sound?.attrs.tempo;
  if (metronome) {
    const type = value(metronome, "beat-unit");
    const dots = all(metronome, "beat-unit-dot").length;
    const unit = tempoUnits.find(item => item.xml === type && dots === Number(item.value[0] === 3))?.value;
    const n = Number(value(metronome, "per-minute"));
    if (unit && n >= 20 && n <= 320 && !child(metronome, "beat-unit-tied")) {
      const bpm = Math.round(n);
      const tempo = Number(raw);
      const matches = raw === undefined || Math.abs(quarterRate(bpm, unit) - tempo) < 0.0001;
      if (matches || !Number.isFinite(tempo) || tempo < 20 || tempo > 320) {
        if (!matches) warn("Andamento de execução sem valor utilizável. Mantido o metrônomo escrito.");
        if (n !== bpm) warn("Andamento arredondado para BPM inteiro.");
        return { bpm, unit, writtenOnly: raw === undefined || !matches };
      }
      warn("Metrônomo e som divergentes. Confira a unidade de andamento.");
    } else warn("Metrônomo sem andamento equivalente.");
  }
  if (raw === undefined) return;
  const bpm = Number(raw);
  if (!Number.isFinite(bpm) || bpm < 20 || bpm > 320) {
    warn("Andamento fora dos limites ou no meio do compasso.");
    return;
  }
  if (!Number.isInteger(bpm)) warn("Andamento arredondado para BPM inteiro.");
  return { bpm: Math.round(bpm), unit: quarter, writtenOnly: false };
}

/** A unidade pertence ao metrônomo. sound.tempo é sempre por semínima.
 * Só recuperar uma curva quando o par de indicações da mesma pauta e
 * compasso tem origem, destino e limites inequívocos. */
export function tempos(warn: Warn) {
  let ramp: {
    bar: Measure; key: string; words: string; keep: () => void;
    stop?: Fraction; target?: number; ambiguous?: boolean;
  } | undefined;
  function begin(node: Node, bar: Measure, start: Fraction, words: string, keep: () => void) {
    const key = node.attrs.id?.match(/^(SMgradual-P\d+-\d+)-start$/)?.[1];
    if (!key || start[0] || !["accel.", "rit.", "a tempo"].includes(words)) {
      if (key || /^(rit(?:ard(?:ando)?)?|rall(?:entando)?|accel(?:erando)?)\.?$/iu.test(words)) {
        warn("Indicação de variação gradual mantida como texto. Confira o andamento.");
      }
      return false;
    }
    if (ramp) {
      ramp.ambiguous = true;
      return false;
    }
    ramp = { bar, key, words, keep };
    return true;
  }
  function read(node: Node, bar: Measure, written: Fraction, played: Fraction,
      metronome: Node | undefined, sound: Node | undefined) {
    const tempo = tempoOf(metronome, sound, warn);
    if (!tempo) return;
    const start = tempo.writtenOnly ? written : played;
    if (ramp && ramp.bar === bar && node.attrs.id === ramp.key + "-end") {
      if (ramp.stop || compare(bar.tempoUnit ?? quarter, tempo.unit)) {
        ramp.ambiguous = true;
      } else {
        ramp.stop = start;
        ramp.target = tempo.bpm;
      }
      return;
    }
    if (/^SMgradual-P\d+-\d+-end$/.test(node.attrs.id ?? "")) {
      warn("Fim de variação gradual sem início correspondente. Confira o andamento.");
      return;
    }
    if (start[0]) {
      warn("Andamento fora dos limites ou no meio do compasso.");
      return;
    }
    if (bar.bpm !== undefined && (bar.bpm !== tempo.bpm || compare(bar.tempoUnit ?? quarter, tempo.unit))) {
      warn("Mais de uma indicação de andamento na pauta. Confirme o valor inicial.");
    }
    bar.bpm = tempo.bpm;
    if (compare(tempo.unit, quarter)) bar.tempoUnit = tempo.unit;
    else delete bar.tempoUnit;
  }
  function finish(extent: Fraction) {
    if (!ramp) return;
    const { bar, words, target, stop } = ramp;
    if (!ramp.ambiguous && bar.bpm && target && stop && !compare(stop, extent) &&
        words === (target > bar.bpm ? "accel." : target < bar.bpm ? "rit." : "a tempo")) {
      bar.tempoTo = target;
      warn(gradualPlayback);
    } else {
      ramp.keep();
      warn("Variação gradual sem extremos compatíveis no compasso. Confira a indicação de texto e o andamento.");
    }
  }
  return { begin, read, finish };
}
