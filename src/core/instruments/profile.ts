import { z } from "zod";
import { initialProfiles, expansion } from "./catalog";

const identifier = z.string().regex(/^[A-Za-z0-9_-][A-Za-z0-9_.:-]{0,127}$/);
const midi = z.number().int().min(0).max(127);
const lines = z.number().int().min(1).max(24);
const label = (limit: number) => z.string().max(limit).regex(/\S/);
const clef = z.enum(["treble", "bass", "alto", "tenor", "percussion"]);
export type Clef = z.infer<typeof clef>;
const hitSchema = z.object({
  id: identifier,
  name: label(100),
  line: lines,
  head: z.enum(["normal", "X", "CX", "DI", "SQ", "TU", "TD", "CI"]),
  midi,
  input: midi.optional(),
  voice: z.number().int().min(1).max(4).optional(),
  stem: z.enum(["up", "down"]).optional(),
}).strict();

export type KitHit = z.infer<typeof hitSchema>;

// Os perfis originais do formato 1 têm só os três campos obrigatórios.
// Abrir esses projetos não acrescenta dados da edição atual do catálogo.
export const instrumentSchema = z.object({
  id: identifier,
  name: label(200),
  writtenOffset: z.number().int().min(-48).max(48),
  family: label(120).optional(),
  region: label(100).optional(),
  variant: label(120).optional(),
  aliases: z.array(label(200)).max(40).optional(),
  writtenDiatonic: z.number().int().min(-32).max(32).optional(),
  abbr: label(40).optional(),
  version: z.number().int().positive().safe().optional(),
  clef: clef.optional(),
  clefs: z.array(clef).min(1).max(5).optional(),
  lines: lines.optional(),
  grand: z.boolean().optional(),
  low: midi.optional(),
  high: midi.optional(),
  absoluteLow: midi.optional(),
  absoluteHigh: midi.optional(),
  program: midi.optional(),
  sound: z.enum(["synth", "none"]).optional(),
  strings: z.array(midi).min(1).max(24).optional(),
  pairs: z.array(z.union([z.literal(0), z.literal(12), z.literal(-12)]).nullable()).min(1).max(24).optional(),
  frets: z.number().int().min(1).max(48).optional(),
  capo: z.number().int().min(0).max(48).optional(),
  percussion: z.boolean().optional(),
  kit: z.array(hitSchema).min(1).max(128).optional(),
}).strict().superRefine((p, ctx) => {
  function invalid(field: string, message: string) {
    ctx.addIssue({ code: "custom", path: [field], message });
  }
  const limits = [p.absoluteLow, p.low, p.high, p.absoluteHigh].filter(n => n !== undefined);
  if (limits.some((n, i) => i > 0 && n < limits[i - 1]!)) {
    invalid("high", "Mantenha a extensão sugerida dentro dos limites absolutos, do grave ao agudo.");
  }
  if (p.clefs && (new Set(p.clefs).size !== p.clefs.length || (p.clef && !p.clefs.includes(p.clef)))) {
    invalid("clefs", "Inclua a clave padrão e não repita claves.");
  }
  if (p.pairs && p.pairs.length !== p.strings?.length) {
    invalid("pairs", "Cada ordem precisa indicar se há outra corda e o intervalo dela.");
  }
  if (!p.strings && (p.frets !== undefined || p.capo !== undefined)) {
    invalid("strings", "Defina as cordas antes das casas ou do capotraste.");
  }
  if (p.strings) {
    if (p.kit || p.percussion) invalid("strings", "O perfil de golpes não admite TAB.");
    if (p.frets === undefined) invalid("frets", "Informe o limite de casas da TAB.");
    const capo = p.capo ?? 0;
    if (p.strings.some((pitch, index) => {
      const paired = pitch + (p.pairs?.[index] ?? 0);
      return paired < 0 || paired + capo > 127;
    })) invalid("pairs", "O par de cordas ultrapassa os limites MIDI.");
    if (capo > (p.frets ?? 0) || p.strings.some(pitch => pitch + capo > 127)) {
      invalid("capo", "Capotraste fora do braço ou da extensão MIDI.");
    }
  }
  if (p.kit) {
    if (!p.percussion) invalid("percussion", "Ative a percussão para usar um mapa de golpes.");
    const ids = new Set<string>(), positions = new Set<string>(), sounds = new Set<string>();
    const inputs = new Set<number>();
    for (const hit of p.kit) {
      const input = hit.input ?? hit.midi;
      if (inputs.has(input)) invalid("kit", "Use uma tecla MIDI de entrada diferente para cada golpe.");
      inputs.add(input);
      const position = hit.line + "/" + hit.head, sound = hit.line + "/" + hit.midi;
      if (hit.line > (p.lines ?? 5)) invalid("kit", "Golpe fora das linhas da pauta.");
      if (ids.has(hit.id) || positions.has(position) || sounds.has(sound)) {
        invalid("kit", "Use IDs próprios e diferencie cabeça e som na mesma linha.");
      }
      ids.add(hit.id);
      positions.add(position);
      sounds.add(sound);
    }
  }
});

export type Instrument = z.infer<typeof instrumentSchema>;

export function validateProfile(value: unknown): Instrument {
  return instrumentSchema.parse(value);
}

/** Os avisos de extensão não mudam a altura nem impedem exceções conscientes. */
export function checkRange(instrument: Instrument, midi: number): "inside" | "warning" | "outside" {
  const { low, high, absoluteLow = 0, absoluteHigh = 127 } = instrument;
  if (!Number.isInteger(midi) || midi < absoluteLow || midi > absoluteHigh) return "outside";
  if ((low !== undefined && midi < low) || (high !== undefined && midi > high)) return "warning";
  return "inside";
}

export function soundFallback(instrument: Instrument): string {
  return instrument.sound === "none"
    ? "Somente notação, sem áudio"
    : "Síntese aproximada, sem amostra própria";
}

// Guardar o original separado das cópias editáveis e da lista entregue à interface.
const originals = initialProfiles.map(validateProfile);
export const catalog: Instrument[] = structuredClone(originals);

export type Candidate = Pick<Instrument, "id" | "name"> & { family: string; priority: "P0" | "P1" };
export const candidates: Candidate[] = [
  ...originals.map(({ id, name, family }) => ({ id, name, family: family!, priority: "P0" as const })),
  ...expansion,
];

function normalize(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replaceAll("♭", " bemol").replace(/[^a-z0-9]+/g, " ").trim();
}

function terms(p: Instrument) {
  return [p.name, p.id, ...(p.aliases ?? [])].map(normalize);
}

export function searchProfiles(query: string): Instrument[] {
  const key = normalize(query);
  return structuredClone(originals.filter(p =>
    [...terms(p), normalize(p.family ?? ""), normalize(p.abbr ?? ""),
      normalize(p.region ?? ""), normalize(p.variant ?? "")].some(term => term.includes(key)),
  ));
}

export function profile(key: string): Instrument {
  // A voz genérica pertence às primeiras obras e a F02. Não é uma das seis vozes P0.
  if (key === "voice" || key === "vocal" || normalize(key) === "voz") {
    return {
      id: key === "vocal" ? "vocal" : "voice", name: "Voz", writtenOffset: 0,
      version: 1, clef: "treble", lines: 5, program: 52, sound: "synth",
    };
  }
  // O ID legado "tenor" identifica o sax, o nome exato "Tenor" identifica a voz.
  const normalized = normalize(key);
  const entry = originals.find(p => p.id === key) ?? originals.find(p => p.name === key)
    ?? originals.find(p => terms(p).includes(normalized));
  if (!entry) throw new Error("Instrumento indisponível. Escolha um perfil ou crie um instrumento.");
  return structuredClone(entry);
}
