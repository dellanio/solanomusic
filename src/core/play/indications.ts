import type { Project } from "../archive";
import { staffMeasures } from "./route";

// Marcas sem ponto final, duração ou altura suficiente continuam visíveis
// na partitura. A execução não presume uma alteração de tempo ou de afinação.
const writtenOnly = new Map(Object.entries({
  fermata: "fermata", slur: "ligadura de expressão", breath: "respiração", caesura: "cesura",
  trill: "trinado", trillLine: "trinado prolongado", mordent: "mordente",
  invertedMordent: "mordente invertido", turn: "grupeto", invertedTurn: "grupeto invertido",
  tremolo: "trêmolo", arpeggio: "arpejo", appoggiatura: "apojatura sem altura",
  acciaccatura: "apojatura breve sem altura", glissando: "glissando",
  ottava: "oitava acima", ottavaBassa: "oitava abaixo", quindicesima: "duas oitavas acima",
  crescendo: "crescendo", diminuendo: "diminuendo", ritardando: "ritardando",
  accelerando: "accelerando", aTempo: "a tempo", rubato: "rubato",
  pedal: "pedal", pedalUp: "retirada do pedal", softPedal: "una corda", treCorde: "tre corde",
  upBow: "arco para cima", downBow: "arco para baixo", arco: "arco", pizz: "pizzicato",
  open: "corda solta", harmonic: "harmônico", stopped: "som fechado", snapPizz: "pizzicato de Bartók",
  palmMute: "abafamento com a palma", vibrato: "vibrato", bend: "bend",
}));

/** Resume uma vez cada indicação, mesmo que o compasso volte em um ritornelo. */
export function playbackWarnings(p: Project, bars: { index: number }[], partIds?: string[]) {
  const indices = new Set(bars.map(b => b.index));
  const parts = new Set(partIds);
  const silent = new Set<string>();
  let grace = false;
  let fp = false;
  for (const part of p.score.parts) {
    if (parts.size && !parts.has(part.id)) continue;
    for (const staff of staffMeasures(part)) for (const index of indices) {
      for (const voice of staff[index]!.voices) for (const event of voice.events) {
        const ornament = event.kind === "note" && event.grace?.length;
        if (ornament) grace = true;
        for (const mark of event.marks ?? []) {
          if (ornament && (mark === "appoggiatura" || mark === "acciaccatura")) continue;
          if (mark === "fp") fp = true;
          const label = writtenOnly.get(mark);
          if (label) silent.add(label);
        }
      }
    }
  }
  const warnings: string[] = [];
  if (silent.size) warnings.push("Apenas na partitura, sem efeito no som — " + [...silent].join(", ") + ".");
  if (grace) warnings.push("Aproximação de ornamentos. As alturas escritas ocupam o início da nota, sem alongar o compasso.");
  if (fp) warnings.push("Forte-piano aproximado. O ataque é forte e os ataques seguintes passam a piano.");
  return warnings;
}
