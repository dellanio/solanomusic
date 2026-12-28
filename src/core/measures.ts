import { checkPositions } from "./indications";
import { maxProjectBytes, parseProject, type Project } from "./archive";
import { mapStaffs, staffs, type Measure, type MusicEvent, type Score, type Staff, type Voice } from "./model";
import { joinPlayerSpans, splitPlayerSpans } from "./instruments/player-data";
import { checkJoinedSigns, splitSigns } from "./measure-signs";
import { addPickup, setPickup } from "./pickup";
import { playbackRoute } from "./play/route";
import { exercises } from "./exercises";
import { invalidTies } from "./ties";
import { compare, fraction, subtract, sum, type Fraction } from "./time";

export type MeasureAction =
  | { kind: "insert"; side: "before" | "after"; count?: number }
  | { kind: "duplicate" | "delete" | "join" }
  | { kind: "move"; to: number }
  | { kind: "split"; at: Fraction }
  | { kind: "signature"; meter?: Fraction; groups?: number[] | null; key?: string | null;
      clef?: NonNullable<Measure["clef"]> | null; bpm?: number | null }
  | { kind: "renumber"; number: number | null }
  | { kind: "pickup"; mode: "insert" | "convert" | "carry"; length: Fraction };

export type MeasurePreview = {
  project: Project;
  index: number;
  summary: string;
  warnings: string[];
  route: number[];
  requiresConfirmation: boolean;
};

type Signature = Extract<MeasureAction, { kind: "signature" }>;
const zero: Fraction = [0, 1];
const id = () => crypto.randomUUID();
const span = (bar: Measure) => bar.pickup ?? fraction(...bar.meter);
const end = (event: MusicEvent) => sum([event.start, event.duration]);
const linked = (event: MusicEvent) => event.marks?.some(m => m === "tie" || m === "slur");
const rest = (start: Fraction, duration: Fraction, hidden = false): MusicEvent =>
  ({ id: id(), kind: "rest", start, duration, hidden });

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

function blank(source: Measure): Measure {
  return {
    id: id(), meter: source.meter,
    ...(source.groups ? { groups: source.groups.slice() } : {}),
    voices: source.voices.map(voice => ({
      ...voice, id: id(), events: [rest(zero, fraction(...source.meter),
        voice.events.every(e => e.kind === "rest" && e.hidden))],
    })),
  };
}

function duplicate(source: Measure): Measure[] {
  const copy: Measure = structuredClone(source);
  const tuplets = new Map<string, string>();
  copy.id = id();
  delete copy.startNumber;
  for (const voice of copy.voices) {
    voice.id = id();
    for (const event of voice.events) {
      event.id = id();
      if (event.tuplet) {
        if (!tuplets.has(event.tuplet)) tuplets.set(event.tuplet, id());
        event.tuplet = tuplets.get(event.tuplet)!;
      }
    }
  }
  const first = { ...source };
  if (source.bar === "repeatStart") delete copy.bar;
  else if (source.bar && source.bar !== "single") delete first.bar;
  return [first, copy];
}

/** Só pausas livres podem encolher. A verificação inclui todas as vozes ocultas. */
function fit(voice: Voice, length: Fraction): Voice {
  const events: MusicEvent[] = [];
  for (const event of voice.events) {
    if (compare(end(event), length) <= 0) {
      events.push(event);
      continue;
    }
    if (event.tuplet) throw new Error("A nova fórmula cortaria uma quiáltera.");
    if (event.kind === "note") throw new Error("Uma nota excede a capacidade do compasso.");
    if (event.marks?.length || event.text) throw new Error("A fórmula cortaria uma pausa com texto ou sinal.");
    if (compare(event.start, length) < 0) events.push({ ...event, duration: subtract(length, event.start) });
  }
  const last = events.at(-1);
  const start = last ? end(last) : zero;
  if (compare(start, length) < 0) {
    events.push(rest(start, subtract(length, start), last?.kind === "rest" && last.hidden));
  }
  return { ...voice, events };
}

function signature(bar: Measure, options: Signature, local: boolean): Measure {
  const next = { ...bar };
  if (options.meter) {
    const [beats, unit] = options.meter;
    if (!fraction(beats, unit)[0]) throw new Error("A fórmula precisa de um numerador positivo.");
    if (bar.pickup && compare(bar.pickup, options.meter) >= 0) {
      throw new Error("A anacruse deve ser menor que a fórmula impressa.");
    }
    if (beats !== bar.meter[0] || unit !== bar.meter[1]) delete next.groups;
    next.meter = [beats, unit];
    if (bar.players?.some(spanOfPlayer => compare(spanOfPlayer.to, span(next)) > 0))
      throw new Error("A nova fórmula cortaria um vínculo de músico. Libere o trecho excedente antes de encurtar.");
    if (compare(span(next), span(bar))) next.voices = bar.voices.map(v => fit(v, span(next)));
  }
  if (options.groups === null) delete next.groups;
  else if (options.groups !== undefined) {
    const groups = options.groups;
    if (!groups.length || groups.length > 64 || groups.some(n => !Number.isInteger(n) || n < 1 || n > 64)
      || groups.reduce((a, b) => a + b, 0) !== next.meter[0]) {
      throw new Error("A soma dos grupos precisa ser igual ao numerador. Use até 64 grupos de 1 a 64.");
    }
    next.groups = groups.slice();
  }
  if (options.key === null) delete next.key;
  else if (options.key !== undefined) next.key = options.key;
  if (bar.tempoTo !== undefined && ((options.bpm !== undefined && options.bpm !== bar.bpm) || compare(span(next), span(bar)))) {
    throw new Error("Reveja a variação de andamento antes de mudar a duração ou o pulso inicial da coluna.");
  }
  if (options.bpm === null) {
    delete next.bpm;
    delete next.tempoUnit;
  }
  else if (options.bpm !== undefined) {
    if (!Number.isInteger(options.bpm) || options.bpm < 20 || options.bpm > 320) {
      throw new Error("Escolha um andamento de 20 a 320 bpm.");
    }
    next.bpm = options.bpm;
  }
  if (local && options.clef === null) delete next.clef;
  else if (local && options.clef) next.clef = options.clef;
  return next;
}

function denominator(a: number, b: number) {
  let x = a;
  let y = b;
  while (y) [x, y] = [y, x % y];
  const result = (a / x) * b;
  if (!Number.isSafeInteger(result)) throw new Error("A divisão exige uma resolução excessiva.");
  return result;
}

function scaled(bar: Measure, unit: number) {
  return (bar.groups ?? [bar.meter[0]]).map(value => value * (unit / bar.meter[1]));
}

function splitGroups(groups: number[], beats: number): [number[], number[]] {
  const a: number[] = [], b: number[] = [];
  for (const value of groups) {
    const left = Math.min(value, beats);
    if (left) a.push(left);
    if (value > left) b.push(value - left);
    beats -= left;
  }
  return [a, b];
}

function checkTuplets(voice: Voice) {
  const seen = new Set<string>();
  for (let i = 0; i < voice.events.length; i++) {
    const first = voice.events[i]!;
    const group = first.tuplet;
    if (!group) continue;
    const count = first.ratio?.actual ?? 3;
    if (seen.has(group) || !Number.isInteger(count) || count < 2 || count > 32) {
      throw new Error("O grupo de quiáltera deve ser único e contíguo na voz.");
    }
    for (let j = 0; j < count; j++) {
      const member = voice.events[i + j];
      if (member?.tuplet !== group || member.ratio?.actual !== first.ratio?.actual ||
        member.ratio?.normal !== first.ratio?.normal || member.ratio?.unit !== first.ratio?.unit ||
        compare(member.duration, first.duration)) {
        throw new Error("A alteração deixaria uma quiáltera incompleta ou com durações diferentes.");
      }
    }
    seen.add(group);
    i += count - 1;
  }
}

/** A continuação não recebe novo ataque de sílaba, cifra, texto, apojatura ou dinâmica. */
function cutVoice(voice: Voice, at: Fraction, outgoing: Map<string, string>): [Voice, Voice] {
  const before: MusicEvent[] = [], after: MusicEvent[] = [];
  for (const event of voice.events) {
    const stop = end(event);
    if (compare(stop, at) <= 0) before.push(event);
    else if (compare(event.start, at) >= 0) after.push({ ...event, start: subtract(event.start, at) });
    else {
      if (event.tuplet) throw new Error("Escolha um ponto fora da quiáltera.");
      const duration = subtract(at, event.start);
      const tail = subtract(stop, at);
      if (event.kind === "rest") {
        before.push({ ...event, duration });
        after.push(rest(zero, tail, event.hidden));
      } else {
        const marks = event.marks?.filter(m => m === "tie" || m === "slur") ?? [];
        const start = event.marks?.filter(m => m !== "tie" && m !== "slur") ?? [];
        before.push({ ...event, duration, marks: [...start, "tie"] });
        const next: typeof event = { ...event, id: id(), start: zero, duration: tail };
        for (const key of ["text", "lyrics", "lyric", "chord", "chordAnalysis", "diagram", "chordReview",
          "grace", "marks", "gate", "beam"]) Reflect.deleteProperty(next, key);
        if (marks.length) {
          next.marks = marks;
          outgoing.set(event.id, next.id);
        }
        after.push(next);
      }
    }
  }
  splitSigns(before, after);
  const pair: [Voice, Voice] = [{ ...voice, events: before }, { ...voice, id: id(), events: after }];
  for (const v of pair) checkTuplets(v);
  return pair;
}

function split(bar: Measure, at: Fraction, outgoing: Map<string, string>, pickup = false): [Measure, Measure] {
  if (bar.tempoTo !== undefined) throw new Error("Retire a variação de andamento antes de dividir o compasso.");
  const capacity = span(bar);
  if (!fraction(...at)[0] || compare(at, capacity) >= 0) {
    throw new Error("A divisão deve ficar entre o início e o fim do compasso.");
  }
  if (bar.pickup && !pickup) throw new Error("Complete a anacruse antes de dividi-la.");
  const voices = bar.voices.map(voice => cutVoice(voice, at, outgoing));
  const first: Measure = { ...bar, voices: voices.map(([left]) => left) };
  const second: Measure = { id: id(), meter: bar.meter, voices: voices.map(([, right]) => right) };
  if (bar.bar && bar.bar !== "repeatStart") {
    second.bar = bar.bar;
    delete first.bar;
  }
  if (pickup) {
    first.pickup = fraction(...at);
    if (bar.groups) second.groups = bar.groups.slice();
    second.voices = second.voices.map(v => fit(v, span(second)));
  } else {
    const unit = denominator(bar.meter[1], at[1]);
    const beats = at[0] * (unit / at[1]);
    first.meter = [beats, unit];
    second.meter = [bar.meter[0] * (unit / bar.meter[1]) - beats, unit];
    if (bar.groups) [first.groups, second.groups] = splitGroups(scaled(bar, unit), beats);
  }
  splitPlayerSpans(bar, at, first, second);
  return [first, second];
}

function joinVoice(a: Voice | undefined, b: Voice | undefined, first: Fraction, second: Fraction): Voice {
  const events = a?.events.slice() ?? [rest(zero, first, true)];
  if (b) {
    for (const e of b.events) events.push({ ...e, start: sum([first, e.start]) });
  } else events.push(rest(first, second, true));
  const result: Voice = { ...(a ?? b!), events };
  if (a?.name && b?.name && a.name !== b.name) {
    throw new Error("A mesma voz tem nomes distintos nos dois compassos. Confira os nomes antes de unir.");
  }
  if (b?.name) result.name = b.name;
  if (a?.lyricLanguages && b?.lyricLanguages) {
    const languages = a.lyricLanguages.slice();
    for (const [i, language] of b.lyricLanguages.entries()) {
      if (language && languages[i] && language.toLowerCase() !== languages[i]!.toLowerCase()) {
        throw new Error("Os compassos têm idiomas distintos na mesma estrofe.");
      }
      languages[i] ??= language;
    }
    result.lyricLanguages = languages;
  } else if (b?.lyricLanguages) result.lyricLanguages = b.lyricLanguages.slice();
  checkTuplets(result);
  return result;
}

function join(a: Measure, b: Measure): Measure {
  checkJoinedSigns(a, b);
  if (a.pickup || b.pickup) throw new Error("Complete a anacruse antes de unir os compassos.");
  if (a.tempoTo !== undefined || b.tempoTo !== undefined) {
    throw new Error("A união deslocaria o destino de uma variação de andamento.");
  }
  if (b.bpm !== undefined) throw new Error("Há uma mudança de andamento na segunda coluna.");
  if (b.rehearsal) throw new Error("Há uma marca de ensaio na segunda coluna.");
  if (b.startNumber !== undefined) throw new Error("Retire a referência de numeração antes de unir.");
  if ((b.key && b.key !== a.key) || (b.clef && b.clef !== a.clef)) {
    throw new Error("A união apagaria uma indicação de armadura ou de clave.");
  }
  if ((a.bar && a.bar !== "single" && a.bar !== "repeatStart") || b.bar === "repeatStart" ||
      (a.bar === "repeatStart" && b.bar && b.bar !== "single")) {
    throw new Error("A união apagaria uma barra de repetição, dupla ou final.");
  }
  const unit = denominator(a.meter[1], b.meter[1]);
  const groups = [...scaled(a, unit), ...scaled(b, unit)];
  const result: Measure = {
    ...a, meter: [groups.reduce((n, item) => n + item, 0), unit],
    voices: Array.from({ length: Math.max(a.voices.length, b.voices.length) },
      (_, i) => joinVoice(a.voices[i], b.voices[i], span(a), span(b))),
  };
  if (a.groups || b.groups) result.groups = groups;
  if (a.bar !== "repeatStart") {
    if (b.bar) result.bar = b.bar;
    else delete result.bar;
  }
  joinPlayerSpans(a, b, result);
  return result;
}

// As duas notas antigas precisam continuar ligadas entre si. Uma nova nota
// da mesma altura no lugar do destino também seria um erro de edição.
function links(score: Score, validate: boolean) {
  const result = new Map<string, string>();
  for (const line of staffs(score)) {
    for (const [index, bar] of line.measures.entries()) {
      for (const [v, voice] of bar.voices.entries()) {
        if (validate) checkTuplets(voice);
        for (const [i, event] of voice.events.entries()) {
          if (!linked(event)) continue;
          const next = voice.events[i + 1] ?? line.measures[index + 1]?.voices[v]?.events[0];
          if (validate && (!next || invalidTies([event, next]).includes(event.id))) {
            throw new Error("Compasso " + measureLabel(line.measures, index) + " — a alteração deixaria uma ligadura sem destino.");
          }
          if (next) result.set(event.id, next.id);
        }
      }
    }
  }
  return result;
}

function checkLinks(before: Score, after: Score, outgoing: Map<string, string>) {
  const next = links(after, true);
  const previous = links(before, false);
  if (!previous.size) return;
  const live = new Set<string>();
  for (const staff of staffs(after)) for (const bar of staff.measures) for (const voice of bar.voices) {
    for (const e of voice.events) live.add(e.id);
  }
  for (const [from, to] of previous) {
    if (!live.has(from) && !live.has(to)) continue;
    if (next.get(outgoing.get(from) ?? from) !== to) {
      throw new Error("A alteração separaria uma ligadura. Revise as duas pontas antes de prosseguir.");
    }
  }
}

function adjustLayout(p: Project, score: Score) {
  const positions = new Map<string, number>();
  const successor = new Map<string, string>();
  for (const line of staffs(score)) {
    for (const [i, bar] of line.measures.entries()) positions.set(bar.id, i);
  }
  for (const line of staffs(p.score)) {
    for (const [i, bar] of line.measures.entries()) {
      const next = line.measures[i + 1];
      if (!positions.has(bar.id) && next) successor.set(bar.id, next.id);
    }
  }
  const remap = (ids: string[]) => {
    const kept = new Set(ids.map(key => successor.get(key) ?? key).filter(key => positions.has(key)));
    return Array.from(kept).sort((a, b) => positions.get(a)! - positions.get(b)!);
  };
  const source = p.score.parts[0]!.measures[0]!.id;
  const target = score.parts[0]!.measures[0]!.id;
  const layouts = { ...p.layouts, breaks: remap(p.layouts.breaks.map(key => key === source ? target : key)) };
  if (p.layouts.overrides) {
    layouts.overrides = p.layouts.overrides.map(item => ({
      ...item,
      ...(item.systemBreaks ? { systemBreaks: remap(item.systemBreaks) } : {}),
      ...(item.pageBreaks ? { pageBreaks: remap(item.pageBreaks) } : {}),
    }));
  }
  return layouts;
}

function checkBreaks(p: Project, index: number) {
  const ids = new Set(staffs(p.score).map(staff => staff.measures[index]!.id));
  const anchored = (list?: string[]) => list?.some(key => ids.has(key));
  if (anchored(p.layouts.breaks) || p.layouts.overrides?.some(o => anchored(o.systemBreaks) || anchored(o.pageBreaks))) {
    throw new Error("A segunda coluna inicia um exercício ou tem quebra de sistema ou página.");
  }
}

function deletion(bars: Measure[]) {
  let notes = 0, labels = 0;
  for (const bar of bars) {
    if (bar.bar?.startsWith("repeat")) throw new Error("Retire a barra de repetição antes de excluir o compasso.");
    if (bar.rehearsal) labels++;
    for (const voice of bar.voices) for (const e of voice.events) {
      if (e.kind === "note") {
        notes += 1 + (e.extra?.length ?? 0) + (e.grace?.length ?? 0);
        labels += (e.lyrics?.filter(Boolean).length ?? (e.lyric ? 1 : 0)) + (e.chord ? 1 : 0);
      }
      if (e.text) labels++;
      if (e.marks?.length) labels += e.marks.length;
    }
  }
  return "A exclusão remove " + notes + (notes === 1 ? " nota" : " notas") + " e " + labels +
    (labels === 1 ? " indicação." : " indicações.");
}

const labels: Record<MeasureAction["kind"], string> = {
  insert: "Inserção", duplicate: "Duplicação", delete: "Exclusão", move: "Mudança de posição",
  split: "Divisão", join: "União", signature: "Indicações da coluna", renumber: "Numeração", pickup: "Anacruse",
};

/** Produz a prévia sem consumir a revisão. O editor decide aplicá-la em um único passo. */
export function previewMeasures(
  p: Project, index: number, action: MeasureAction, staffId = p.score.parts[0]!.id,
): MeasurePreview {
  const lines = staffs(p.score);
  const count = lines[0]!.measures.length;
  const valid = (i: number) => Number.isInteger(i) && i >= 0 && i < count;
  if (!valid(index)) throw new Error("Escolha um compasso da grade.");
  if (!lines.some(s => s.id === staffId)) throw new Error("Escolha uma pauta da grade.");
  const position = action.kind === "pickup" ? 0 : index;
  const source = lines.map(line => line.measures[position]!);
  const outgoing = new Map<string, string>();
  const warnings: string[] = [];
  let focus = position;
  let amount = 1;
  const groups=exercises(p);
  const owner=groups.find(g=>g.first<=position && g.end>position)!;
  if (action.kind==="delete" && owner.end-owner.first===1 && groups.length>1)
    throw new Error("Mantenha ao menos um compasso em cada exercício.");
  if (action.kind==="move" && (action.to<owner.first || action.to>=owner.end))
    throw new Error("Não mova um compasso entre exercícios. Copie o trecho como outro exercício.");

  if (action.kind === "delete") {
    if (count === 1) throw new Error("Mantenha ao menos um compasso na obra.");
    warnings.push(deletion(source));
    focus = Math.min(position, count - 2);
  } else if (action.kind === "join") {
    if (!valid(position + 1)) throw new Error("Não há compasso seguinte para unir.");
    checkBreaks(p, position + 1);
  } else if (action.kind === "move") {
    if (!valid(action.to) || action.to === position) throw new Error("Escolha outra posição de compasso.");
    if (lines.some(s => s.measures.slice(Math.min(position, action.to), Math.max(position, action.to) + 1)
      .some(m => m.pickup))) throw new Error("A anacruse deve permanecer no início do trecho.");
    focus = action.to;
  } else if (action.kind === "insert") {
    amount = action.count ?? 1;
    if (!Number.isInteger(amount) || amount < 1 || count + amount > 16384) {
      throw new Error("Escolha uma quantidade positiva de compassos dentro do limite de execução.");
    }
    // Mesmo a menor voz nova (id, pausa e dois tempos) ocupa mais de 96
    // bytes no arquivo. Recusar grades impossíveis antes de gerar milhares de ids.
    if (amount * source.reduce((n, m) => n + m.voices.length, 0) * 96 > maxProjectBytes) {
      throw new Error("A quantidade escolhida excede o limite do projeto. Insira menos compassos.");
    }
    if (action.side === "before" && source.some(m => m.pickup)) {
      throw new Error("Insira o compasso após a anacruse.");
    }
    focus = position + (action.side === "after" ? 1 : 0);
  } else if (action.kind === "duplicate") {
    if (source.some(m => m.pickup)) throw new Error("Complete a anacruse antes de duplicá-la.");
    focus++;
  } else if (action.kind === "renumber" && action.number !== null &&
      (!Number.isInteger(action.number) || action.number < 0 || action.number > 999999)) {
    throw new Error("Escolha uma referência de numeração de 0 a 999999.");
  }

  function apply(staff: Staff) {
    const bars = staff.measures.slice();
    const m = bars[position]!;
    switch (action.kind) {
      case "insert": {
        const extra = Array.from({ length: amount }, () => blank(m));
        if (focus===owner.first) {
          if (m.clef) extra[0]!.clef = m.clef;
          if (m.key) extra[0]!.key = m.key;
        }
        if (focus === count && m.bar === "end") {
          extra[extra.length - 1]!.bar = "end";
          bars[position] = { ...m };
          delete bars[position]!.bar;
        }
        bars.splice(focus, 0, ...extra);
        break;
      }
      case "duplicate": bars.splice(position, 1, ...duplicate(m)); break;
      case "delete": bars.splice(position, 1); break;
      case "move":
        bars.splice(position, 1);
        bars.splice(action.to, 0, m);
        break;
      case "split": bars.splice(position, 1, ...split(m, action.at, outgoing)); break;
      case "join": bars.splice(position, 2, join(m, bars[position + 1]!)); break;
      case "signature": bars[position] = signature(m, action, staff.id === staffId); break;
      case "renumber": {
        const updated: Measure = { ...m };
        if (action.number === null) delete updated.startNumber;
        else updated.startNumber = action.number;
        bars[position] = updated;
        break;
      }
      case "pickup": bars.splice(0, 1, ...split(m, action.length, outgoing, true)); break;
    }
    return bars;
  }

  let score: Score;
  if (action.kind === "pickup" && action.mode === "insert") {
    const inserted = addPickup(p.score, action.length);
    const parts = mapStaffs(inserted, staff => {
      const [first, original] = staff.measures;
      if (original?.groups) first!.groups = original.groups.slice();
      if (original?.bpm) first!.bpm = original.bpm;
      if (original?.tempoUnit) first!.tempoUnit = original.tempoUnit;
      return staff.measures;
    });
    score = { ...inserted, parts };
  } else if (action.kind === "pickup" && action.mode === "convert") {
    if (source.some(m => m.tempoTo !== undefined)) {
      throw new Error("A conversão em anacruse deslocaria o destino da variação de andamento.");
    }
    score = setPickup(p.score, action.length);
  } else {
    score = { ...p.score, parts: mapStaffs(p.score, apply) };
  }

  const project = { ...p, score, layouts: checkPositions(score,adjustLayout(p, score),true) };
  checkLinks(p.score, score, outgoing);
  // Folhas antigas guardavam a quebra na barra, inclusive ao mover uma
  // marca de ensaio. Blocos com identidade própria mantêm a ordem da folha.
  if (groups.length>1 && (p.layouts.blocks || action.kind!=="move")) {
    const delta=score.parts[0]!.measures.length-count;
    project.layouts.breaks=groups.map(g=>score.parts[0]!.measures[g.first+(g.first>owner.first?delta:0)]!.id);
  }
  const route = playbackRoute(project,0,false).map(bar=>bar.index);
  parseProject(project);
  const width = score.parts[0]!.measures.length;
  const quantity = (n: number, noun: string) => n + " " + noun + (n === 1 ? "" : "s");
  const summary = labels[action.kind] + " · " + quantity(score.parts.length, "parte") + " · " +
    quantity(lines.length, "pauta") + " · " + quantity(count, "compasso") + " → " + quantity(width, "compasso");
  return { project, index: focus, summary, warnings, route, requiresConfirmation: action.kind === "delete" };
}
