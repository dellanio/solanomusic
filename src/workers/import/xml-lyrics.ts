import type { MusicEvent } from "../../core/model";
import { all, child, integer, invalid, value, type Node } from "./xml-nodes";
import type { Note, Warn } from "./xml-values";

const languageKey = (number = "", name = "") => JSON.stringify([number, name]);

export function lyricDefaults(root: Node, warn: Warn) {
  const defaults = new Map<string, string>();
  const settings = child(root, "defaults");
  if (settings) for (const { attrs } of all(settings, "lyric-language")) {
    const key = languageKey(attrs.number, attrs.name);
    const lang = attrs["xml:lang"];
    if (!lang) warn("Idioma padrão da letra ausente.");
    else if (defaults.has(key)) warn("Mais de um idioma padrão para a letra. Foi mantido o primeiro.");
    else defaults.set(key, lang);
  }
  return (lyric: Node, ordinal: number) => {
    const { number, name } = lyric.attrs;
    return defaults.get(languageKey(number ?? String(ordinal), name)) ??
      defaults.get(languageKey(number ?? String(ordinal))) ??
      defaults.get(languageKey("", name)) ?? defaults.get(languageKey());
  };
}

type Slots = { used: Set<number>; named: Map<string, number> };
type Extension = { verse: number; type: string };

function label(lyric: Node) {
  const { number, name } = lyric.attrs;
  if (number) return /^\d+$/.test(number) ? undefined : "number/" + number;
  return name ? "name/" + name : undefined;
}

/** Uma estrofe com identificador textual pode aparecer sozinha antes da
 * estrofe 1. Reservar os números da voz antes de escolher os lugares livres. */
export function planVerses(measures: Node[], language: ReturnType<typeof lyricDefaults>) {
  const voices = new Map<string, Slots>();
  const extensions = new Map<string, Extension[]>();
  const voiceKey = (node: Node) => value(node, "voice") || "1";
  for (const measure of measures) for (const note of all(measure, "note")) {
    const rows = all(note, "lyric");
    if (!rows.length) continue;
    if (rows.length > 16) invalid("Mais de 16 estrofes em uma nota.");
    const key = voiceKey(note);
    const slots: Slots = voices.get(key) ?? { used: new Set(), named: new Map() };
    for (const [i, lyric] of rows.entries()) {
      if (!label(lyric)) slots.used.add(Number(lyric.attrs.number || i + 1));
    }
    voices.set(key, slots);
  }
  function number(node: Node, lyric: Node, ordinal: number, warn: Warn) {
    const name = label(lyric);
    if (!name) return integer(lyric.attrs.number || String(ordinal), 1, 16, "estrofe");
    const slots = voices.get(voiceKey(node))!;
    const assigned = slots.named.get(name);
    if (assigned) return assigned;
    let verse = 1;
    while (slots.used.has(verse)) verse++;
    if (verse > 16) invalid("Estrofes demais.");
    slots.used.add(verse);
    slots.named.set(name, verse);
    warn("Estrofe com identificação textual. A numeração da cópia usa a posição " + verse + ".");
    return verse;
  }
  function remember(id: string, verse: number, extension: Node) {
    const list = extensions.get(id) ?? [];
    list.push({ verse, type: extension.attrs.type ?? "" });
    extensions.set(id, list);
  }
  function check(previous: MusicEvent | undefined, event: MusicEvent, next: MusicEvent | undefined, warn: Warn) {
    const current = extensions.get(event.id);
    if (!current || event.kind !== "note") return;
    for (const { verse, type } of current) {
      const before = previous && extensions.get(previous.id)?.find(item => item.verse === verse)?.type;
      const after = next && extensions.get(next.id)?.find(item => item.verse === verse)?.type;
      const linkedBack = before === "start" || before === "continue";
      const linkedForward = after === "continue" || after === "stop";
      const placeholder = event.lyrics?.[verse - 1] === "_";
      const valid = (type === "start" && !placeholder && !linkedBack && linkedForward) ||
        (type === "continue" && placeholder && linkedBack && linkedForward) ||
        (type === "stop" && placeholder && linkedBack && !linkedForward);
      if (!valid) {
        warn("Confira o melisma da estrofe " + verse + ". A sequência de extensões está incompleta.");
      }
    }
  }
  return { language, number, remember, check };
}

export type Verses = ReturnType<typeof planVerses>;

export function lyrics(node: Node, note: Note, verses: Verses, warn: Warn, languages: (string | null)[]) {
  for (const [i, lyric] of all(node, "lyric").entries()) {
    const verse = verses.number(node, lyric, i + 1, warn);
    if (lyric.attrs.name) warn("O nome da estrofe " + verse + " fica no original.");
    if (lyric.attrs["print-object"] === "no") warn("A letra oculta no original fica visível na cópia.");
    if (child(lyric, "end-line") || child(lyric, "end-paragraph")) warn("Confira a quebra de linha ou de parágrafo da letra.");
    if (child(lyric, "humming") || child(lyric, "laughing")) warn("Gesto vocal sem equivalente na letra.");
    const fallback = verses.language(lyric, i + 1);
    const extension = child(lyric, "extend");
    const parts = all(lyric, "text");
    let token = "";
    let elisions = 0;
    for (const item of lyric.children) {
      if (item.name === "elision") {
        token += "‿";
        elisions++;
      }
      if (item.name !== "text") continue;
      token += item.text;
      const lang = item.attrs["xml:lang"] ?? fallback;
      if (!lang) continue;
      if (lang.length > 35 || !/^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/.test(lang)) {
        warn("Idioma da letra incompatível na estrofe " + verse + ".");
        continue;
      }
      while (languages.length < verse) languages.push(null);
      const prior = languages[verse - 1];
      if (prior && prior.toLowerCase() !== lang.toLowerCase()) {
        warn("Há mais de um idioma na estrofe " + verse + " desta voz. Foi mantido o primeiro.");
      } else languages[verse - 1] = lang;
    }
    if (extension) {
      verses.remember(note.id, verse, extension);
      if (!token) token = "_";
    }
    if ((parts.length && parts.length !== elisions + 1) || (extension && parts.length && extension.attrs.type !== "start")) {
      warn("Confira as elisões e extensões da letra.");
    }
    if (!token) continue;
    const type = all(lyric, "syllabic").at(-1)?.text.trim();
    if (type === "begin" || type === "middle") token += "-";
    note.lyrics ??= [];
    while (note.lyrics.length < verse) note.lyrics.push("");
    if (note.lyrics[verse - 1]) warn("Mais de uma sílaba na mesma estrofe e nota.");
    note.lyrics[verse - 1] = token;
    if (verse === 1) note.lyric = token;
  }
}
