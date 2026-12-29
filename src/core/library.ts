import { z } from "zod";
import type { Project } from "./archive";

const natural = z.number().int().nonnegative().safe();
const clean = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR");
const tag = z.string().trim().min(1).max(48).regex(/^[^,\u0000-\u001f\u007f]+$/);
export const placement = z.object({
  folder: z.string().trim().max(64).regex(/^[^/\\\u0000-\u001f\u007f]*$/)
    .refine(name => name !== "." && name !== ".."),
  tags: z.array(tag).max(16).refine(tags => new Set(tags.map(clean)).size === tags.length),
  favorite: z.boolean(),
}).strict();
export const organize = placement.extend({ base: natural.positive(), version: natural }).strict();
export const cardSchema = placement.extend({
  version: natural,
  composer: z.string().max(120),
  arranger: z.string().max(120),
  instruments: z.array(z.string().max(200)).max(512),
  bars: natural.positive(),
  meter: z.string().regex(/^[1-9]\d*\/[1-9]\d*$/),
  thumbnail: z.array(natural.max(127)).max(8),
}).strict();

export type Card = z.infer<typeof cardSchema>;
export type Placement = z.infer<typeof placement>;
export type LibraryItem = {
  id: string;
  title: string;
  updated: number;
  revision: number;
  card: Card;
};
export type Filter = { text: string; folder: string | null; favorites: boolean };

export function cardFor(project: Project, previous?: Card): Card {
  const parts = project.score.parts;
  const bars = parts[0]!.measures;
  const used = new Set(parts.map(p => p.instrumentId));
  const instruments = new Set(project.instruments.filter(i => used.has(i.id)).map(i => i.name));
  const thumbnail: number[] = [];
  preview: for (const part of parts) {
    for (const staff of [part, ...(part.staves ?? [])]) {
      for (const bar of staff.measures.slice(0, 4)) {
        for (const voice of bar.voices) {
          for (const event of voice.events) {
            if (event.kind === "note") thumbnail.push(event.midi);
            if (thumbnail.length === 8) break preview;
          }
        }
      }
      if (thumbnail.length) break preview;
    }
  }
  return {
    folder: previous?.folder ?? "",
    favorite: previous?.favorite ?? false,
    tags: previous?.tags.slice() ?? [],
    version: previous?.version ?? 0,
    composer: project.layouts.composer ?? "",
    arranger: project.layouts.arranger ?? "",
    instruments: [...instruments].slice(0, 512),
    bars: bars.length,
    meter: bars[0]!.meter.join("/"),
    thumbnail,
  };
}

export function matchItem(item: LibraryItem, filter: Filter) {
  const { card } = item;
  if (filter.favorites && !card.favorite) return false;
  if (filter.folder !== null && filter.folder !== card.folder) return false;
  const terms = clean(filter.text.trim()).split(/\s+/u);
  const text = clean([item.title, card.composer, card.arranger, card.folder,
    ...card.instruments, ...card.tags].join(" "));
  return terms.every(term => text.includes(term));
}

export function changePlacement(card: Card, expected: number, next: Placement): Card | null {
  const data = placement.parse(next);
  const same = data.folder === card.folder && data.favorite === card.favorite &&
    JSON.stringify(data.tags) === JSON.stringify(card.tags);
  if (same && (expected === card.version || expected + 1 === card.version)) return card;
  if (expected !== card.version) return null;
  return { ...card, ...data, version: card.version + 1 };
}
