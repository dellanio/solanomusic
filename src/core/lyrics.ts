import { staffs, mapStaffs, validateScore, type Voice, type Score, type MusicEvent } from "./model";

function syllables(text: string) {
  const tokens = text.trim().match(/[^\s_-]+-?|_/gu) ?? [];
  if (tokens.some((token) => token.length > 1024)) throw new Error("Sílaba longa demais.");
  return tokens;
}

function distribute(voices: Voice[], startId: string, verse: number, text: string): Voice[] {
  if (!Number.isInteger(verse) || verse < 1 || verse > 16)
    throw new RangeError("Escolha uma estrofe de 1 a 16.");
  const tokens = syllables(text);
  if (!tokens.length) throw new Error("Informe o texto da estrofe.");
  let active = false;
  let index = 0;
  const result = voices.map((voice) => {
    const events = voice.events.map((event): MusicEvent => {
      if (event.id === startId) active = true;
      if (!active || event.kind === "rest" || index === tokens.length) return event;
      const lyrics = event.lyrics?.slice() ?? (event.lyric ? [event.lyric] : []);
      while (lyrics.length < verse) lyrics.push("");
      lyrics[verse - 1] = tokens[index++]!;
      return { ...event, lyrics, lyric: lyrics[0]! };
    });
    return { ...voice, events };
  });
  if (!active) throw new Error("Escolha uma nota inicial desta voz.");
  if (index < tokens.length)
    throw new Error(
      "Sílabas excedentes: " + (tokens.length - index) + ". Acrescente notas ou ajuste a letra.",
    );
  return result;
}

export function assignLyrics(voice: Voice, verse: number, text: string): Voice {
  return distribute([voice], voice.events[0]!.id, verse, text)[0]!;
}

/** Cada compasso tem IDs próprios. Seguir o índice da voz dentro da mesma parte. */
export function addLyrics(
  score: Score,
  voiceId: string,
  startId: string,
  verse: number,
  text: string,
): Score {
  const part = staffs(score).find((p) => p.measures.some((m) => m.voices.some((v) => v.id === voiceId)));
  if (!part) throw new Error("A voz selecionada não existe.");
  const first = part.measures.findIndex((m) => m.voices.some((v) => v.id === voiceId));
  const ordinal = part.measures[first]!.voices.findIndex((v) => v.id === voiceId);
  const voices = part.measures.slice(first).flatMap((m) => m.voices[ordinal] ?? []);
  if (!voices[0]!.events.some((e) => e.id === startId))
    throw new Error("Escolha uma nota inicial desta voz.");
  const updated = distribute(voices, startId, verse, text);
  const byId = new Map(updated.map((v) => [v.id, v]));
  const measures = part.measures.map((m) => ({ ...m, voices: m.voices.map((v) => byId.get(v.id) ?? v) }));
  return validateScore({
    ...score,
    parts: mapStaffs(score, p => p === part ? measures : p.measures),
  });
}
