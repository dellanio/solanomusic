import type { Project } from "../archive";

export type Mix = Record<string, {
  solo?: boolean;
  mute?: boolean;
  volume?: number;
  pan?: number;
  instrument?: string;
}>;

export type Mp3Clicks = { countIn?: boolean | undefined; metronome?: boolean | undefined };

/** Escolha exclusiva da entrega. A ausência de cliques preserva pedidos antigos. */
export function selectedMp3Clicks(choice?: Mp3Clicks) {
  const countIn = choice?.countIn === true;
  const metronome = choice?.metronome === true;
  return countIn || metronome ? {
    mp3Clicks: { ...(countIn ? { countIn } : {}), ...(metronome ? { metronome } : {}) },
  } : {};
}

export type PlaybackOptions = {
  mp3Clicks?: Mp3Clicks;
  mix?: Mix;
  scope?: "full" | "current";
  light?: boolean;
  linear?: boolean;
  startMeasure?: number;
  endMeasure?: number;
  parts?: string[];
};

type SoundProfile = Project["instruments"][number] & {
  program?: number | undefined;
  percussion?: boolean | undefined;
  sound?: "synth" | "none" | undefined;
};

// Projetos 0.3.0 não gravavam o programa do perfil.
const programs = new Map(
  Object.entries({
    piano: 0,
    guitar: 24,
    violin: 40,
    cello: 42,
    bass: 43,
    voice: 52,
    vocal: 52,
    trumpet: 56,
    alto: 65,
    tenor: 66,
    clarinet: 71,
    flute: 73,
  }),
);

export function soundProfile(p: Project, id: string) {
  const profile: SoundProfile | undefined = p.instruments.find(item => item.id === id);
  if (!profile) throw new Error("Timbre indisponível para o instrumento " + id + ".");
  const program = profile.program ?? programs.get(id) ?? 0;
  if (!Number.isInteger(program) || program < 0 || program > 127) {
    throw new Error("Programa MIDI inválido para " + profile.name + ".");
  }
  return {
    name: profile.name,
    percussion: profile.percussion ?? id === "kit",
    sound: profile.sound ?? "synth",
    program,
  };
}

function level(value: number | undefined, fallback: number, minimum: number) {
  if (value === undefined) return fallback;
  if (!Number.isFinite(value)) throw new Error("Valor de mixagem inválido.");
  return Math.max(minimum, Math.min(1, value));
}

/** A saída completa ignora o estado transitório do ensaio, inclusive a escolha de timbre. */
export function resolveMix(
  p: Project,
  mix: Mix = {},
  scope: "full" | "current" = "full",
  parts: string[] = [],
) {
  const selected = new Set(parts);
  const known = new Set(p.score.parts.map(part => part.id));
  for (const id of selected) {
    if (!known.has(id)) throw new Error("A parte escolhida não pertence ao projeto.");
  }
  const settings = (id: string) =>
    scope === "current" && Object.hasOwn(mix, id) ? mix[id] : undefined;
  const solo = p.score.parts.some(part => settings(part.id)?.solo);
  return p.score.parts.flatMap(part => {
    if (selected.size && !selected.has(part.id)) return [];
    const strip = settings(part.id);
    if (strip?.mute || (solo && !strip?.solo)) return [];
    const volume = level(strip?.volume, 1, 0);
    if (!volume) return [];
    const pan = level(strip?.pan, 0, -1);
    const instrument = strip?.instrument ?? part.instrumentId;
    const { name } = soundProfile(p, instrument);
    return [{ partId: part.id, instrument, name, volume, pan }];
  });
}

export type MixPart = ReturnType<typeof resolveMix>[number];
