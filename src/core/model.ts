import { z } from "zod";
import { tempoUnits } from "./play/tempo";
import { playerSchema, playerSpanSchema, validatePlayers } from "./instruments/player-data";
import { validateCrossStaff } from "./instruments/cross-staff";
import { chordFields } from "./chord-data";
import { compare, fraction, sum, type Fraction } from "./time";

export const identifier = z.string().regex(/^[A-Za-z0-9_-][A-Za-z0-9_.:-]{0,127}$/);
const natural = z.number().int().nonnegative().safe();
const positive = natural.positive();
const position = z.tuple([natural, positive]).readonly();
const duration = z.tuple([positive, positive]).readonly();
export const tempoUnit = duration.refine(([n,d]) => tempoUnits.some(({value}) => n === value[0] && d === value[1]),
  "Unidade de andamento inválida.");

export const insertion = z.object({
  id: identifier,
  voiceId: identifier,
  start: position,
  duration,
  midi: natural.max(127),
}).strict();

const base = {
  id: identifier, start: position, duration,
  text: z.string().max(256).optional(),
  marks: z.array(identifier).max(64).optional(),
  tuplet: identifier.optional(),
  ratio: z.object({actual:positive.min(2).max(32),normal:positive.max(32),
    unit:positive.max(128).refine(n=>Number.isInteger(Math.log2(n)))}).strict().optional(),
  beam: z.enum(["join","break"]).optional(),
};
const musicalEvent = z.discriminatedUnion("kind", [
  z.object({
    crossStaff: z.literal(true).optional(),
    ...base, ...chordFields, kind: z.literal("note"), midi: natural.max(127),
    head: z.enum(["X", "CX", "DI", "SQ", "TU", "TD", "CI"]).optional(),
    tab: z.object({ string: positive.max(24), fret: natural.max(48) }).strict().optional(),
    extraTabs: z.array(z.object({string:positive.max(24),fret:natural.max(48)}).strict().nullable()).max(15).optional(),
    hit: identifier.optional(),
    grace: z.array(natural.max(127)).min(1).max(16).optional(),
    gate: positive.max(100).optional(),
    stem: z.enum(["up","down"]).optional(),
    extra: z.array(natural.max(127)).max(15).optional(),
    accidental: z.enum(["#", "b", "n", "##", "bb"]).optional(),
    lyrics: z.array(z.string().max(1024)).max(16).optional(),
    lyric: z.string().max(1024).optional(), chord: z.string().max(128).optional(),
  }).strict(),
  z.object({ ...base, kind: z.literal("rest"), hidden: z.boolean() }).strict(),
]);

const voice = z.object({
  name: z.string().trim().min(1).max(64).optional(),
  id: identifier, events: z.array(musicalEvent).min(1),
  lyricLanguages: z.array(z.string().max(35).regex(/^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/).nullable()).max(16).optional(),
}).strict();
const measure = z.object({
  players: z.array(playerSpanSchema).min(1).max(64).optional(),
  pickup: duration.optional(),
  startNumber: natural.max(999999).optional(),
  bpm: positive.min(20).max(320).optional(),
  tempoUnit: tempoUnit.optional(),
  tempoTo: positive.min(20).max(320).optional(),
  groups: z.array(positive.max(64)).min(1).max(64).optional(),
  clef: z.enum(["treble", "bass", "alto", "tenor", "percussion"]).optional(),
  key: z.string().regex(/^[A-G][b#]?m?$/).optional(),
  bar: z.enum(["single", "double", "end", "repeatStart", "repeatEnd", "repeatBoth"]).optional(),
  rehearsal: z.string().max(80).optional(),
  id: identifier, meter: duration, voices: z.array(voice).min(1),
}).strict();
const staff = z.object({ id: identifier, measures: z.array(measure).min(1) }).strict();
const part = z.object({
  staves: z.array(staff).max(3).optional(),
  id: identifier, instrumentId: identifier, measures: z.array(measure).min(1),
}).strict();
const scoreSchema = z.object({
  players: z.array(playerSchema).min(1).max(256).optional(),
  id: identifier, title: z.string().max(1024), revision: natural,
  parts: z.array(part).min(1),
}).strict();

export type Score = z.infer<typeof scoreSchema>;
export type Part = Score["parts"][number];
export type Staff = z.infer<typeof staff>;
export type Measure = z.infer<typeof measure>;
export type Voice = z.infer<typeof voice>;
export type MusicEvent = z.infer<typeof musicalEvent>;

/** A pauta principal permanece em part.measures para abrir arquivos da versão 0.3. */
export function staffs(score: Score): Staff[] {
  return score.parts.flatMap(part => [part, ...(part.staves ?? [])]);
}

/** Atualiza a grade sem converter a segunda pauta do piano em outro instrumento. */
export function mapStaffs(score: Score, change: (staff: Staff) => Measure[]): Part[] {
  return score.parts.map(part => {
    const measures = change(part);
    if (!part.staves) return { ...part, measures };
    return { ...part, measures, staves: part.staves.map(s => ({ ...s, measures: change(s) })) };
  });
}

export function partFor(score: Score, staffId: string) {
  const part = score.parts.find(p => p.id === staffId || p.staves?.some(s => s.id === staffId));
  if (!part) throw new Error("A pauta não pertence a esta grade.");
  return part;
}

/** Uma voz é uma linha do tempo completa. Pausas ocultas também ocupam tempo. */
export function collectIds(score: Score) {
  const ids = new Set<string>();
  function unique(id: string) {
    if (ids.has(id)) throw new Error("Identificador repetido: " + id);
    ids.add(id);
  }

  const explicitGroups = new Set<string>();
  natural.parse(score.revision);
  unique(score.id);
  for (const player of score.players ?? []) unique(player.id);
  for (const staff of staffs(score)) {
    unique(staff.id);
    for (const measure of staff.measures) {
      unique(measure.id);
      if (measure.groups && measure.groups.reduce((total,n)=>total+n,0) !== measure.meter[0]) {
        throw new Error("Os grupos de pulsação devem somar " + measure.meter[0] + ".");
      }
      if (measure.pickup && compare(measure.pickup, measure.meter) >= 0) {
        throw new Error("Anacruse maior ou igual ao compasso.");
      }
      for (const voice of measure.voices) {
        unique(voice.id);
        let cursor: Fraction = [0, 1];
        let membersLeft = 0;
        let group: MusicEvent | undefined;
        for (const event of voice.events) {
          unique(event.id);
          if (event.ratio || membersLeft) {
            const r = event.ratio;
            if (!r || !event.tuplet) throw new Error("Quiáltera sem grupo completo.");
            if (membersLeft === 0) {
              if (explicitGroups.has(event.tuplet)) throw new Error("Grupo de quiáltera repetido.");
              explicitGroups.add(event.tuplet);
              group = event;
              membersLeft = r.actual;
            }
            if (event.tuplet !== group?.tuplet || r.actual !== group.ratio?.actual ||
                r.normal !== group.ratio.normal || r.unit !== group.ratio.unit ||
                compare(event.duration, fraction(r.normal, r.actual * r.unit)) !== 0)
              throw new Error("A razão ou duração diverge no grupo da quiáltera.");
            membersLeft--;
          }
          if (compare(event.start, cursor) !== 0) throw new Error("Lacuna ou sobreposição na voz.");
          for (const value of [event.start, event.duration]) {
            if (fraction(...value)[1] !== value[1]) throw new Error("Fração sem redução.");
          }
          cursor = sum([cursor, event.duration]);
        }
        if (membersLeft) throw new Error("Grupo de quiáltera incompleto.");
        if (compare(cursor, measure.pickup ?? measure.meter) !== 0) throw new Error("Duração divergente do compasso.");
      }
    }
  }
  return ids;
}

/** A montagem de partes admite trechos incompletos. Um projeto publicável exige a grade inteira. */
export function validateGrid(score: Score) {
  validateCrossStaff(score);
  const reference = score.parts[0]?.measures;
  if (!reference?.length) throw new Error("A grade deve conter ao menos um compasso.");
  // Um arquivo importado pode declarar os acentos em apenas uma pauta.
  const patterns = new Map<number,string>();
  for (const staff of staffs(score)) {
    if (staff.measures.length !== reference.length) throw new Error("Número de compassos diferente na grade.");
    for (const [index, measure] of staff.measures.entries()) {
      const other = reference[index]!;
      if (measure.groups) {
        const pattern = measure.meter[1] + "/" + measure.groups.join("+");
        if (patterns.has(index) && patterns.get(index) !== pattern)
          throw new Error("Compasso " + (index+1) + " com agrupamentos divergentes na grade.");
        patterns.set(index,pattern);
      }
      if (compare(measure.pickup ?? measure.meter, other.pickup ?? other.meter) !== 0)
        throw new Error("Tempos incompatíveis na grade no compasso " + (index + 1) + ".");
    }
  }
  validatePlayers(score);
}

export function validateScore(score: Score) {
  collectIds(score);
  return score;
}

export function parseScore(value: unknown): Score {
  return validateScore(scoreSchema.parse(value));
}
