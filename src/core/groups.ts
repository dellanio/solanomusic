import { staffs, type MusicEvent, type Voice } from "./model";
import { type Project } from "./archive";
import { compare, fraction, subtract, sum, type Fraction } from "./time";

export type Ratio = NonNullable<MusicEvent["ratio"]>;

export function tupletLengths({ actual, normal, unit }: Ratio) {
  if (!Number.isInteger(actual) || actual < 2 || actual > 32 ||
      !Number.isInteger(normal) || normal < 1 || normal > 32 ||
      !Number.isInteger(Math.log2(unit)) || unit < 1 || unit > 128)
    throw new Error("Informe de 2 a 32 figuras, no tempo de 1 a 32, com unidade de 1 a 1/128.");
  return { span: fraction(normal, unit), each: fraction(normal, actual * unit) };
}

function rest(start: Fraction, duration: Fraction, hidden = false): MusicEvent {
  return { id: crypto.randomUUID(), kind: "rest", hidden, start, duration };
}

/** O primeiro ataque pode ser redistribuído. Um segundo ataque ou indicação
 * dentro do intervalo bloqueia a operação inteira, sem alterar a voz. */
export function setTuplet(v: Voice, at: Fraction, ratio: Ratio) {
  const { span, each } = tupletLengths(ratio);
  const start = fraction(...at);
  const stop = sum([start, span]);
  const end = (e: MusicEvent) => sum([e.start, e.duration]);
  const left = v.events.findIndex(e => compare(end(e), start) > 0);
  const right = v.events.findIndex(e => compare(end(e), stop) >= 0);
  if (left < 0 || right < left) throw new Error("A quiáltera ultrapassa o compasso.");
  const first = v.events[left]!;
  const last = v.events[right]!;
  const anchored = compare(first.start, start) === 0;
  for (const e of v.events.slice(left, right + 1)) {
    if (e.tuplet) throw new Error("O trecho já contém um grupo de quiáltera.");
    if (e.kind === "note" && (e !== first || !anchored || compare(e.duration, span) > 0))
      throw new Error("A quiáltera cortaria ou substituiria outra nota.");
    if (e.kind === "rest" && e !== first && (e.text || e.marks?.length))
      throw new Error("Há uma pausa com indicação no intervalo.");
    if (e.marks?.some(mark => mark === "tie" || mark === "slur"))
      throw new Error("Revise a ligadura antes de criar o grupo.");
  }
  const segment: MusicEvent[] = [];
  if (!anchored) segment.push({ ...first, duration: subtract(start, first.start) });
  const tuplet = crypto.randomUUID();
  const ids: string[] = [];
  let cursor = start;
  for (let i = 0; i < ratio.actual; i++) {
    const base = anchored && i === 0 ? first : rest(cursor, each);
    segment.push({ ...base, start: cursor, duration: each, tuplet, ratio: { ...ratio } });
    ids.push(base.id);
    cursor = sum([cursor, each]);
  }
  if (compare(stop, end(last)) < 0)
    segment.push(rest(stop, subtract(end(last), stop), last.kind === "rest" && last.hidden));
  v.events.splice(left, right - left + 1, ...segment);
  return ids;
}

export function canBeam(e: MusicEvent | undefined) {
  return e?.kind === "note" && (e.ratio ? e.ratio.unit >= 8 :
    compare(e.duration, e.tuplet ? [1, 6] : [1, 4]) < 0);
}

/** A exceção é armazenada na fronteira esquerda de cada figura. */
export function setBeam(p: Project, ids: string[], mode: "join" | "break" | "auto") {
  const selected = new Set(ids);
  const v = staffs(p.score).flatMap(s => s.measures.flatMap(m => m.voices))
    .find(v => v.events.some(e => selected.has(e.id)));
  const items = v?.events.filter(e => selected.has(e.id)) ?? [];
  const index = v?.events.indexOf(items[0]!) ?? -1;
  if (!v || !items.length || items.length !== ids.length || items.at(-1) !== v.events[index + ids.length - 1])
    throw new Error("Selecione figuras consecutivas de uma voz no mesmo compasso.");
  if (mode !== "auto" && (!items.every(canBeam) ||
      (mode === "join" && items.length === 1 && !canBeam(v.events[index - 1]))))
    throw new Error("Selecione colcheias ou figuras mais curtas. Para unir, inclua a nota anterior.");
  for (const [i, e] of items.entries()) {
    if (mode === "auto" || (mode === "join" && !i && items.length > 1)) delete e.beam;
    else e.beam = mode;
  }
}
