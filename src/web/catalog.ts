// Os IDs também são usados pelo histórico e pelo desenho. Nunca os traduza.
export const categories = [
  "Notas",
  "Sinais",
  "Dinâmica",
  "Pauta",
  "Forma",
  "Texto",
  "Técnica",
  "Favoritos",
] as const;
export type Category = (typeof categories)[number];
export type Command = {
  id: string;
  kind:
    | "mode"
    | "duration"
    | "accidental"
    | "dots"
    | "voice"
    | "action"
    | "mark"
    | "head"
    | "stem"
    | "key"
    | "clef"
    | "meter"
    | "bar"
    | "text";
  value: string;
  category: Category;
  group: string;
  label: string;
  glyph: string;
  aliases: string;
};

type SymbolEntry = [value: string, label: string, glyph: string, aliases?: string];

export const commands: Command[] = [];

function add(category: Category, group: string, kind: Command["kind"], entries: SymbolEntry[]) {
  for (const [value, label, glyph, aliases = ""] of entries) {
    commands.push({
      id: kind === "mark" ? value : kind + "-" + value,
      kind,
      value,
      category,
      group,
      label,
      glyph,
      aliases,
    });
  }
}

// Notação SMuFL na família Bravura carregada pelo VexFlow.
add("Notas", "Entrada", "mode", [
  ["note", "Notas", "Notas", "escrever"],
  ["rest", "Pausas", "Pausas", "silêncio descanso"],
]);

add("Notas", "Duração", "duration", [
  ["1", "Semibreve", "\uE1D2", "1/1 inteira"],
  ["2", "Mínima", "\uE1D3", "1/2 metade"],
  ["4", "Semínima", "\uE1D5", "1/4 quarto"],
  ["8", "Colcheia", "\uE1D7", "1/8 oitavo"],
  ["16", "Semicolcheia", "\uE1D9", "1/16"],
  ["32", "Fusa", "\uE1DB", "1/32"],
  ["64", "Semifusa", "\uE1DD", "1/64"],
  ["128", "Quartifusa", "\uE1DF", "1/128 quasi semifusa"],
  ["0.5", "Breve", "\uE1D0", "dupla semibreve 2/1"],
]);

export const restGlyphs: Record<string, string> = {
  "0.5": "\uE4E2",
  1: "\uE4E3",
  2: "\uE4E4",
  4: "\uE4E5",
  8: "\uE4E6",
  16: "\uE4E7",
  32: "\uE4E8",
  64: "\uE4E9",
  128: "\uE4EA",
};

add("Notas", "Acidentes", "accidental", [
  ["#", "Sustenido", "\uE262", "sharp"],
  ["b", "Bemol", "\uE260", "flat"],
  ["n", "Bequadro", "\uE261", "natural"],
  ["##", "Dobrado sustenido", "\uE263", "duplo sustenido"],
  ["bb", "Dobrado bemol", "\uE264", "duplo bemol"],
]);
add("Notas", "Prolongar", "dots", [
  ["1", "Ponto de aumento", "•", "pontuada"],
  ["2", "Dois pontos de aumento", "••", "duplo"],
  ["3", "Três pontos de aumento", "•••", "triplo"],
]);
add("Notas", "Prolongar", "action", [["triplet", "Tercina", "³", "quiáltera 3:2 trio triplet"]]);
add("Notas", "Prolongar", "mark", [
  ["tie", "Ligadura de prolongamento", "⌒", "ligar duração sustentar tie"],
]);
add(
  "Notas",
  "Voz",
  "voice",
  ["1", "2", "3", "4", "5", "6", "7", "8"].map((n) => [n, "Voz " + n, n]),
);
add("Notas", "Editar", "action", [
  ["erase", "Apagar nota", "Apagar", "excluir remover"],
  ["clearMarks", "Limpar sinais", "Limpar sinais", "apagar símbolos articulações"],
]);

add("Notas", "Ritmo", "action", [
  ["tuplet", "Quiáltera personalizada", "n:m", "ritmo quintina sextina septina grupo irregular"],
  ["beamJoin", "Unir barras", "Unir", "agrupar colcheias haste"],
  ["beamBreak", "Separar barras", "Separar", "quebrar agrupamento haste"],
  ["beamAuto", "Barras automáticas", "Métrica", "restaurar agrupamento de barras"],
]);

add("Sinais", "Articulações", "mark", [
  ["accent", "Acento", "\uE4A0", "acentuar ataque"],
  ["staccato", "Staccato", "\uE4A2", "destacar destacado"],
  ["tenuto", "Tenuto", "\uE4A4", "sustentado"],
  ["marcato", "Marcato", "\uE4AC", "marcado"],
  ["staccatissimo", "Staccatissimo", "\uE4A6", "staccatíssimo"],
  ["portato", "Portato", "\uE4B2", "mezzo staccato"],
  ["slur", "Ligadura de expressão", "⌢", "fraseado legato ligar"],
]);
add("Sinais", "Respiração", "mark", [
  ["fermata", "Fermata", "\uE4C0", "suspensão coroa"],
  ["breath", "Respiração", "\uE4CE", "respirar vírgula"],
  ["caesura", "Cesura", "\uE4D1", "pausa geral corte"],
]);
add("Sinais", "Ornamentos", "mark", [
  ["trill", "Trinado", "\uE566", "trilo tr"],
  ["mordent", "Mordente", "\uE56D"],
  ["invertedMordent", "Mordente invertido", "\uE56C"],
  ["turn", "Grupeto", "\uE567", "gruppetto"],
  ["invertedTurn", "Grupeto invertido", "\uE568", "gruppetto invertido"],
  ["appoggiatura", "Apojatura", "\uE562", "apogiatura nota de graça"],
  ["acciaccatura", "Apojatura breve", "\uE560", "acciaccatura apogiatura curta"],
  ["tremolo", "Trêmolo", "\uE222"],
  ["arpeggio", "Arpejo", "\uE63C", "arpejado"],
]);
add("Sinais", "Linhas", "mark", [
  ["glissando", "Glissando", "gliss.", "deslizar"],
  ["trillLine", "Trinado prolongado", "tr∼", "linha de trinado"],
  ["ottava", "Oitava acima", "8va", "oitavar alta"],
  ["ottavaBassa", "Oitava abaixo", "8vb", "oitavar baixa 8ba"],
  ["quindicesima", "Duas oitavas acima", "15ma", "décima quinta"],
]);

add("Dinâmica", "Intensidade", "mark", [
  ["pppp", "Pianissississimo", "\uE529"],
  ["ppp", "Pianississimo", "\uE52A"],
  ["pp", "Pianissimo", "\uE52B", "muito suave"],
  ["p", "Piano", "\uE520", "suave"],
  ["mp", "Mezzo piano", "\uE52C", "meio piano"],
  ["mf", "Mezzo forte", "\uE52D", "meio forte"],
  ["f", "Forte", "\uE522"],
  ["ff", "Fortissimo", "\uE52F", "muito forte"],
  ["fff", "Fortississimo", "\uE530"],
  ["ffff", "Fortissississimo", "\uE531"],
  ["sfz", "Sforzato", "\uE539", "sforzando"],
  ["fp", "Forte-piano", "\uE534"],
]);
add("Dinâmica", "Reguladores", "mark", [
  ["crescendo", "Crescendo", "\uE53E", "abrir aumentar volume cresc"],
  ["diminuendo", "Diminuendo", "\uE53F", "fechar baixar volume decrescendo diminuindo dim"],
]);
add("Dinâmica", "Variações de andamento", "mark", [
  ["ritardando", "Ritardando", "rit.", "desacelerar"],
  ["accelerando", "Accelerando", "accel.", "acelerar"],
  ["aTempo", "A tempo", "a tempo", "retomar andamento"],
  ["rubato", "Rubato", "rubato"],
]);

add("Pauta", "Claves", "clef", [
  ["treble", "Clave de Sol", "\uE050", "violino aguda"],
  ["bass", "Clave de Fá", "\uE062", "baixo grave"],
  ["alto", "Clave de Dó na 3ª linha", "\uE05C", "viola contralto"],
  ["tenor", "Clave de Dó na 4ª linha", "\uE05C", "tenor"],
  ["percussion", "Clave de percussão", "\uE069", "bateria"],
]);
add(
  "Pauta",
  "Fórmula de compasso",
  "meter",
  ["2/4", "3/4", "4/4", "6/8", "2/2", "3/8", "5/4", "5/8", "7/8", "9/8", "12/8", "6/4"].map((meter) => [
    meter,
    "Compasso " + meter,
    meter,
    "métrica",
  ]),
);
add("Pauta", "Armadura de clave", "key", [
  ["C", "Dó maior", "Dó", "lá menor"],
  ["G", "Sol maior", "Sol", "mi menor 1 sustenido"],
  ["D", "Ré maior", "Ré", "si menor 2 sustenidos"],
  ["A", "Lá maior", "Lá", "fá sustenido menor 3 sustenidos"],
  ["E", "Mi maior", "Mi", "dó sustenido menor 4 sustenidos"],
  ["B", "Si maior", "Si", "sol sustenido menor 5 sustenidos"],
  ["F#", "Fá sustenido maior", "Fá♯", "ré sustenido menor 6 sustenidos"],
  ["C#", "Dó sustenido maior", "Dó♯", "lá sustenido menor 7 sustenidos"],
  ["F", "Fá maior", "Fá", "ré menor 1 bemol"],
  ["Bb", "Si bemol maior", "Si♭", "sol menor 2 bemóis"],
  ["Eb", "Mi bemol maior", "Mi♭", "dó menor 3 bemóis"],
  ["Ab", "Lá bemol maior", "Lá♭", "fá menor 4 bemóis"],
  ["Db", "Ré bemol maior", "Ré♭", "si bemol menor 5 bemóis"],
  ["Gb", "Sol bemol maior", "Sol♭", "mi bemol menor 6 bemóis"],
  ["Cb", "Dó bemol maior", "Dó♭", "lá bemol menor 7 bemóis"],
]);

add("Forma", "Compassos", "action", [
  ["region", "Editar região", "Região", "copiar colar voz pauta filtro remover tempo"],
  ["measures", "Estrutura dos compassos", "Estrutura", "renumerar dividir unir mover duplicar antes depois"],
  ["addMeasure", "Adicionar compasso", "+ Compasso", "inserir novo"],
  ["pickup", "Anacruse", "Anacruse", "anacruze compasso parcial incompleto levare"],
]);
add("Forma", "Barras de compasso", "bar", [
  ["single", "Barra simples", "\uE030"],
  ["double", "Barra dupla", "\uE031"],
  ["end", "Barra final", "\uE032"],
  ["repeatStart", "Início de repetição", "\uE040", "ritornelo abrir"],
  ["repeatEnd", "Fim de repetição", "\uE041", "ritornelo voltar fechar"],
  ["repeatBoth", "Repetição dupla", "\uE042", "ritornelo duplo"],
]);
add("Forma", "Repetições e saltos", "mark", [
  ["volta1", "Primeira casa", "1.", "casa 1 primeira vez"],
  ["volta2", "Segunda casa", "2.", "casa 2 segunda vez"],
  ["segno", "Segno", "\uE047", "sinal"],
  ["coda", "Coda", "\uE048", "cauda"],
  ["dc", "Da capo", "D.C.", "do início"],
  ["ds", "Dal segno", "D.S.", "do sinal"],
  ["fine", "Fine", "Fine", "fim"],
  ["toCoda", "Ir para a coda", "al Coda", "to coda"],
]);

add("Texto", "Texto e harmonia", "text", [
  ["lyric", "Letra", "Letra", "sílabas estrofes melisma verso"],
  ["chord", "Cifra", "Cifra", "acordes harmonia"],
  ["text", "Texto livre", "Texto livre", "expressão de pauta anotação"],
  ["rehearsal", "Marca de ensaio", "Ensaio", "letra de ensaio seção"],
  ["tempo", "Andamento", "Andamento", "bpm metrônomo velocidade tempo"],
]);
add("Texto", "Texto e harmonia", "action", [
  ["transpose", "Transpor", "Transpor", "transposição cifra tonalidade"],
]);
add(
  "Texto",
  "Indicações de andamento",
  "mark",
  ["Largo", "Adagio", "Andante", "Moderato", "Allegro", "Presto"].map((name) => [
    name.toLowerCase(),
    name,
    name,
  ]),
);

add("Técnica", "Cabeças de nota", "head", [
  ["normal", "Cabeça normal", "\uE0A4", "padrão"],
  ["X", "Cabeça em X", "\uE0A9", "cruz bateria percussão chimbal"],
  ["CX", "Cabeça em X com círculo", "\uE0B3", "cruz circundada chimbal aberto"],
  ["DI", "Cabeça de losango", "\uE0DB", "diamante harmônico"],
  ["SQ", "Cabeça quadrada", "\uE0B9", "percussão"],
  ["TU", "Cabeça triangular para cima", "\uE0BE", "triângulo percussão"],
  ["TD", "Cabeça triangular para baixo", "\uE0C7", "triângulo invertido"],
  ["CI", "Cabeça com círculo", "\uE0E4", "circundada"],
]);
add("Técnica", "Direção da haste", "stem", [
  ["auto", "Haste automática", "Auto", "restaurar padrão"],
  ["up", "Haste para cima", "\uE1D5", "inverter subir"],
  ["down", "Haste para baixo", "\uE1D6", "inverter descer"],
]);
add("Técnica", "Cordas e arco", "mark", [
  ["upBow", "Arco para cima", "\uE612", "arcada"],
  ["downBow", "Arco para baixo", "\uE610", "arcada"],
  ["pizz", "Pizzicato", "pizz."],
  ["arco", "Arco", "arco"],
  ["open", "Corda solta", "○", "aberto"],
  ["harmonic", "Harmônico", "\uE614"],
  ["stopped", "Som fechado", "+", "abafado"],
  ["snapPizz", "Pizzicato de Bartók", "\uE631", "snap"],
  ["palmMute", "Abafar com a palma", "P.M.", "guitarra palm mute"],
  ["vibrato", "Vibrato", "vib."],
  ["bend", "Bend", "bend", "guitarra"],
]);
add("Técnica", "Pedal", "mark", [
  ["pedal", "Acionar pedal", "\uE650", "sustain piano"],
  ["pedalUp", "Soltar pedal", "\uE655", "levantar piano"],
  ["softPedal", "Una corda", "una corda", "pedal surdina piano"],
  ["treCorde", "Tre corde", "tre corde", "pedal soltar surdina piano"],
]);
add(
  "Técnica",
  "Dedilhado",
  "mark",
  [0, 1, 2, 3, 4, 5].map((n) => ["finger" + n, "Dedo " + n, String(n), "digitação"]),
);

export const byId = new Map(commands.map((item) => [item.id, item]));

function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

const index = commands.map((command) => {
  const { value, label, aliases, group, category, glyph } = command;
  const title = normalize(label);
  return {
    command,
    title,
    value: normalize(value),
    text: normalize([value, label, aliases, group, category, glyph].join(" ")),
  };
});

export function searchCommands(query: string): Command[] {
  const term = normalize(query);
  if (!term) return commands;
  const parts = term.split(/\s+/);
  return index
    .filter((entry) => parts.every((part) => entry.text.includes(part)))
    .map(({ command, title, value }) => ({
      command,
      rank:
        title === term ? 0 : value === term ? 1 : title.startsWith(term) ? 2 : title.includes(term) ? 3 : 4,
    }))
    .sort((a, b) => a.rank - b.rank)
    .map((entry) => entry.command);
}
