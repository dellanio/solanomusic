import { staffs, mapStaffs, validateScore, type Voice, type Score, type MusicEvent } from "./model";

type Line = { voice: Voice; measure: number; printed?:number };
type Anchor = {
  eventId: string;
  voiceId: string;
  measure: number;
  attack: number;
  syllable: string;
  melisma: boolean;
  previous?: string;
  extendsEvent?: string;
};
export type LyricPlan = { available: number; anchors: Anchor[]; overflow: string[] };

function syllables(text: string) {
  // Reconhecer também hífens isolados para não descartar caracteres ao colar.
  const tokens = text.match(/[^\s_-]+-?|_|-/gu) ?? [];
  if (!tokens.length) throw new Error("Informe o texto da estrofe.");
  return tokens.map(token => {
    if (token === "-") throw new Error("Use o hífen depois da sílaba que continua.");
    if (token.length > 1024) throw new Error("Sílaba longa demais.");
    const joined = token.replaceAll("~","‿");
    if (/^‿|‿‿|‿-?$/u.test(joined)) throw new Error("Escreva texto dos dois lados da elisão.");
    return joined;
  });
}

export function verseText(event: MusicEvent, verse: number): string {
  if (event.kind !== "note") return "";
  return event.lyrics?.[verse-1] ?? (verse === 1 ? event.lyric : undefined) ?? "";
}

function continues(previous: MusicEvent | undefined, event: Extract<MusicEvent,{kind:"note"}>) {
  if (previous?.kind !== "note" || !previous.marks?.includes("tie")) return false;
  // Um acorde com pelo menos um novo ataque ainda pode receber sílaba.
  const held = [previous.midi, ...(previous.extra ?? [])];
  return [event.midi, ...(event.extra ?? [])].every(pitch => held.includes(pitch));
}

function plan(line: Line[], startId:string, verse:number, text:string): LyricPlan {
  if (!Number.isInteger(verse) || verse < 1 || verse > 16)
    throw new RangeError("Escolha uma estrofe de 1 a 16.");
  const tokens=syllables(text);
  const anchors:Anchor[]=[];
  let previous:MusicEvent|undefined;
  let previousMeasure=0, available=0;
  let active=false;
  let lastSyllable:string|undefined;
  for (const {voice, measure, printed} of line) {
    if (measure !== previousMeasure+1) {
      previous=undefined;
      lastSyllable=undefined;
    }
    previousMeasure=measure;
    let attack=0;
    for (const event of voice.events) {
      if (event.id === startId) active=true;
      if (event.kind==="note" && !continues(previous,event)) {
        attack++;
        const before=verseText(event,verse);
        if (!active) {
          if (before && before !== "_") lastSyllable=event.id;
        } else {
          const syllable=tokens[available++];
          if (syllable !== undefined) {
            const anchor:Anchor={
              eventId:event.id, voiceId:voice.id, measure:printed??measure, attack, syllable, melisma:syllable==="_",
            };
            if (before) anchor.previous=before;
            if (anchor.melisma) {
              if (!lastSyllable) throw new Error("O melisma precisa de uma sílaba anterior nesta voz.");
              anchor.extendsEvent=lastSyllable;
            } else lastSyllable=event.id;
            anchors.push(anchor);
          }
        }
      }
      previous=event;
    }
  }
  if (!active) throw new Error("Escolha uma nota inicial desta voz.");
  return {available,anchors,overflow:tokens.slice(available)};
}

/** Cada compasso tem IDs próprios. O índice da voz só vale dentro da mesma pauta. */
function selection(score:Score, voiceId:string, startId:string, breaks:readonly string[]=[]) {
  const starts=new Set(breaks);
  const timeline=score.parts[0]!.measures;
  const begins=(index:number)=>Boolean(timeline[index] && starts.has(timeline[index]!.id));
  for (const staff of staffs(score)) {
    for (const [index,measure] of staff.measures.entries()) {
      const ordinal=measure.voices.findIndex(v=>v.id===voiceId);
      if (ordinal<0) continue;
      if (!measure.voices[ordinal]!.events.some(e=>e.id===startId)) {
        throw new Error("Escolha uma nota inicial desta voz.");
      }
      // As quebras são IDs da primeira pauta. A mesma coluna delimita
      // cada voz das demais pautas, inclusive a mão esquerda do piano.
      let first=index;
      while(first>0 && !begins(first)) first--;
      let printed=0;
      const line:Line[]=[];
      for(const [i,m] of staff.measures.entries()) {
        printed=m.startNumber??printed+1;
        if(i<first) continue;
        if(i>index && begins(i)) break;
        const voice=m.voices[ordinal];
        if(voice) line.push({voice,measure:i+1,printed});
      }
      return {staff,line};
    }
  }
  throw new Error("A voz selecionada não existe.");
}

export function previewLyrics(score:Score,voiceId:string,startId:string,verse:number,text:string,breaks?:readonly string[]):LyricPlan {
  return plan(selection(score,voiceId,startId,breaks).line,startId,verse,text);
}

function distribute(line:Line[],startId:string,verse:number,text:string,language?:string) {
  const { anchors, overflow }=plan(line,startId,verse,text);
  if (overflow.length) {
    throw new Error("Sílabas excedentes: " + overflow.length + ". Acrescente notas ou ajuste a letra.");
  }
  const code=language?.trim();
  if (code && (code.length>35 || !/^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/.test(code))) {
    throw new Error("Informe o idioma da estrofe com um código como pt-BR.");
  }
  const targets=new Map(anchors.map(item=>[item.eventId,item.syllable]));
  const updates=new Map<string,Voice>();
  for (const {voice} of line) {
    const next={...voice};
    let changed=false;
    const events=voice.events.map((event):MusicEvent=>{
      const syllable=targets.get(event.id);
      if (event.kind!=="note" || syllable===undefined) return event;
      const lyrics=event.lyrics?.slice() ?? (event.lyric ? [event.lyric] : []);
      while (lyrics.length<verse) lyrics.push("");
      lyrics[verse-1]=syllable;
      changed=true;
      return {...event,lyrics,lyric:lyrics[0]!};
    });
    if (changed) next.events=events;
    if (code!==undefined && (voice.lyricLanguages?.[verse-1] ?? "")!==code) {
      const languages=voice.lyricLanguages?.slice() ?? [];
      while (languages.length<verse) languages.push(null);
      languages[verse-1]=code || null;
      while (languages.at(-1)===null) languages.pop();
      if (languages.length) next.lyricLanguages=languages;
      else delete next.lyricLanguages;
      changed=true;
    }
    if (changed) updates.set(voice.id,next);
  }
  return updates;
}

export function assignLyrics(voice:Voice,verse:number,text:string,language?:string):Voice {
  const first=voice.events[0];
  if (!first) throw new Error("Escolha uma voz com pelo menos uma nota.");
  return distribute([{voice,measure:1}],first.id,verse,text,language).get(voice.id)!;
}

export function addLyrics(
  score:Score, voiceId:string, startId:string, verse:number, text:string, language?:string, breaks?:readonly string[],
):Score {
  const {staff,line}=selection(score,voiceId,startId,breaks);
  const updates=distribute(line,startId,verse,text,language);
  const measures=staff.measures.map(m=>m.voices.some(v=>updates.has(v.id))
    ? {...m, voices:m.voices.map(v=>updates.get(v.id) ?? v)}
    : m);
  return validateScore({...score,parts:mapStaffs(score,s=>s===staff ? measures : s.measures)});
}
