import { strFromU8, unzlibSync } from "fflate";
import type { PDFDocument } from "pdf-lib";
import encoded from "virtual:solano-pdf-fonts";

export type TextFace = "body" | "title" | "subtitle";
export type Resources = Record<TextFace, Uint8Array> & { music?: Uint8Array };
type TextRow = [point: number, id: number, advance: number, substitutions?: [number, number][]];
type TextTable = {
  rows: TextRow[];
  unitsPerEm: number;
  postscriptName: string;
  ascent: number;
  descent: number;
  capHeight: number;
  xHeight: number;
  italicAngle: number;
  bbox: { minX: number; minY: number; maxX: number; maxY: number };
  head: { macStyle: { italic: boolean } };
  post: { isFixedPitch: boolean };
  "OS/2": { sFamilyClass: number };
};
type Tables = Record<TextFace, TextTable> & {
  hashes: Record<TextFace | "music", string>;
  music: { unitsPerEm: number; rows: [number, number, string][] };
};
type Glyph = { id: number; advanceWidth: number; codePoints: number[] };

// Dados imutáveis do build. Não são lidos do projeto nem de uma fonte enviada pelo usuário.
const packed = Uint8Array.from(atob(encoded), value => value.charCodeAt(0));
const tables: Tables = JSON.parse(strFromU8(unzlibSync(packed)));
const shapes = new Map(tables.music.rows.map(([point, advanceWidth, path]) =>
  [point, { advanceWidth, path }] as const));

export const music = {
  unitsPerEm: tables.music.unitsPerEm,
  glyph: (point: number) => shapes.get(point),
};

function textMetrics({ rows, ...descriptor }: TextTable) {
  const characters = new Map<number, Glyph>();
  const substitutions = new Map<number, Glyph[]>();
  for (const [point, id, advanceWidth, alternate] of rows) {
    characters.set(point, { id, advanceWidth, codePoints: [point] });
    if (alternate) substitutions.set(point, alternate.map(([id, advanceWidth]) =>
      ({ id, advanceWidth, codePoints: [point] })));
  }
  function glyphForCodePoint(point: number) {
    const glyph = characters.get(point);
    if (!glyph) throw new Error("Caractere sem métrica na fonte.");
    return glyph;
  }
  return {
    ...descriptor, cff: false, characterSet: [...characters.keys()], glyphForCodePoint,
    layout(value: string) {
      const glyphs: Glyph[] = [];
      for (const ch of value) {
        const point = ch.codePointAt(0)!;
        const alternate = substitutions.get(point);
        if (alternate) glyphs.push(...alternate);
        else glyphs.push(glyphForCodePoint(point));
      }
      return { glyphs };
    },
  };
}

async function verified(bytes: Uint8Array, key: keyof Resources) {
  const copy = Uint8Array.from(bytes);
  const digest = await crypto.subtle.digest("SHA-256", copy);
  const hash = Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, "0")).join("");
  if (hash !== tables.hashes[key]) throw new Error("Integridade da fonte divergente: " + key);
  return copy;
}

/** O editor incorpora os TTF completos. Só o chamador de testes também passa Bravura. */
export async function registerText(doc: PDFDocument, resources: Resources) {
  const [body, title, subtitle] = await Promise.all([
    verified(resources.body, "body"), verified(resources.title, "title"),
    verified(resources.subtitle, "subtitle"),
    ...(resources.music ? [verified(resources.music, "music")] : []),
  ] as const);
  const files = { body, title, subtitle };
  const adapter = {
    create(data: Uint8Array) {
      for (const key of ["body", "title", "subtitle"] as const) {
        if (data === files[key]) return textMetrics(tables[key]);
      }
      throw new Error("Fonte fora do conjunto autorizado.");
    },
  };
  // O pdf-lib 1.17.1 usa a mesma interface para fontes completas e recortes.
  // Limitar a adaptação de tipo à integração que chama somente a primeira via.
  doc.registerFontkit(adapter as unknown as Parameters<PDFDocument["registerFontkit"]>[0]);
  return (key: TextFace) => doc.embedFont(files[key], { subset: false });
}
