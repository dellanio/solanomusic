import { z } from "zod";
import { compare, fraction, sum, type Fraction } from "./time";

export const identifier = z.string().regex(/^[A-Za-z0-9_-][A-Za-z0-9_.:-]{0,127}$/);
const natural = z.number().int().nonnegative().safe();
const positive = natural.positive();
const position = z.tuple([natural, positive]).readonly();
const duration = z.tuple([positive, positive]).readonly();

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
};
const musicalEvent = z.discriminatedUnion("kind", [
  z.object({
    ...base, kind: z.literal("note"), midi: natural.max(127),
    head: z.enum(["X", "CX", "DI", "SQ", "TU", "TD", "CI"]).optional(),
    stem: z.enum(["up","down"]).optional(),
    extra: z.array(natural.max(127)).max(15).optional(),
    accidental: z.enum(["#", "b", "n", "##", "bb"]).optional(),
    lyrics: z.array(z.string().max(1024)).max(16).optional(),
    lyric: z.string().max(1024).optional(), chord: z.string().max(128).optional(),
  }).strict(),
  z.object({ ...base, kind: z.literal("rest"), hidden: z.boolean() }).strict(),
]);

const voice = z.object({ id: identifier, events: z.array(musicalEvent).min(1) }).strict();
const measure = z.object({
  pickup: duration.optional(),
  clef: z.enum(["treble", "bass", "alto", "tenor", "percussion"]).optional(),
  key: z.string().regex(/^[A-G][b#]?m?$/).optional(),
  bar: z.enum(["single", "double", "end", "repeatStart", "repeatEnd", "repeatBoth"]).optional(),
  rehearsal: z.string().max(80).optional(),
  id: identifier, meter: duration, voices: z.array(voice).min(1),
}).strict();
const part = z.object({
  id: identifier, instrumentId: identifier, measures: z.array(measure).min(1),
}).strict();
const scoreSchema = z.object({
  id: identifier, title: z.string().max(1024), revision: natural,
  parts: z.array(part).min(1),
}).strict();

export type Score = z.infer<typeof scoreSchema>;
export type Measure = z.infer<typeof measure>;
export type Voice = z.infer<typeof voice>;
export type MusicEvent = z.infer<typeof musicalEvent>;

/** Uma voz é uma linha do tempo completa. Pausas ocultas também ocupam tempo. */
export function collectIds(score: Score) {
  const ids = new Set<string>();
  function unique(id: string) {
    if (ids.has(id)) throw new Error("Identificador repetido: " + id);
    ids.add(id);
  }

  natural.parse(score.revision);
  unique(score.id);
  for (const part of score.parts) {
    unique(part.id);
    for (const measure of part.measures) {
      unique(measure.id);
      if (measure.pickup && compare(measure.pickup, measure.meter) >= 0) {
        throw new Error("Anacruse maior ou igual ao compasso.");
      }
      for (const voice of measure.voices) {
        unique(voice.id);
        let cursor: Fraction = [0, 1];
        for (const event of voice.events) {
          unique(event.id);
          if (compare(event.start, cursor) !== 0) throw new Error("Lacuna ou sobreposição na voz.");
          for (const value of [event.start, event.duration]) {
            if (fraction(...value)[1] !== value[1]) throw new Error("Fração sem redução.");
          }
          cursor = sum([cursor, event.duration]);
        }
        if (compare(cursor, measure.pickup ?? measure.meter) !== 0) throw new Error("Duração divergente do compasso.");
      }
    }
  }
  return ids;
}

export function validateScore(score: Score) {
  collectIds(score);
  return score;
}

export function parseScore(value: unknown): Score {
  return validateScore(scoreSchema.parse(value));
}
