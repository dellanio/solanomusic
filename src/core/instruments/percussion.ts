import type { Project } from "../archive";
import type { MusicEvent, Part } from "../model";
import { invalidTies } from "../ties";
import { ensureVoice } from "../voices";
import { instrumentSchema, type Instrument, type KitHit } from "./profile";

export type KitEdit =
  | { action: "edit" | "add"; hit: KitHit }
  | { action: "remove"; id: string };

type Note = Extract<MusicEvent, { kind: "note" }>;

export type KitPreview = {
  profile: Instrument;
  linked: number;
  requiresConfirmation: boolean;
  changed: boolean;
};

function equivalent(a: KitHit, b: KitHit) {
  return a.name === b.name && a.line === b.line && a.head === b.head && a.midi === b.midi &&
    (a.input ?? a.midi) === (b.input ?? b.midi) && a.stem === b.stem && a.voice === b.voice;
}

function findProfile(p: Project, partId: string) {
  const part = p.score.parts.find(item => item.id === partId);
  if (!part) throw new Error("Escolha a parte que receberá o mapa.");
  const source = p.instruments.find(item => item.id === part.instrumentId);
  if (!source?.percussion) throw new Error("Escolha um instrumento de percussão sem altura definida.");
  return { part, source };
}

function withKit(source: Instrument, kit: KitHit[]) {
  if (kit.length === 0) throw new Error("Mantenha ao menos uma técnica no mapa.");
  if (kit.length > 128) throw new Error("Um mapa admite até 128 técnicas.");
  const low = Math.min(...kit.map(hit => hit.midi));
  const high = Math.max(...kit.map(hit => hit.midi));
  const result = instrumentSchema.safeParse({
    ...source, kit, low, high, absoluteLow: low, absoluteHigh: high, variant: "Mapa pessoal",
  });
  if (!result.success) {
    const detail = result.error.issues.find(issue => issue.code === "custom");
    throw new Error(detail?.message ??
      "Confira o nome, a linha, a cabeça, a haste, a voz e as teclas MIDI de 0 a 127.");
  }
  return result.data;
}

// A voz e a haste do mapa são padrões de entrada. Uma técnica remapeada
// continua na voz em que foi escrita e conserva a direção escolhida na nota.
function remap(note: Note, hit: KitHit) {
  if (note.midi !== hit.midi) {
    note.midi = hit.midi;
    delete note.accidental;
  }
  if (hit.head === "normal") delete note.head;
  else note.head = hit.head;
}

function checkTies(part: Part, hit: KitHit) {
  for (const staff of [part, ...(part.staves ?? [])]) {
    const lines: MusicEvent[][] = [];
    for (const bar of staff.measures) {
      for (const [index, voice] of bar.voices.entries()) {
        const line = lines[index] ??= [];
        for (const event of voice.events) line.push(event);
      }
    }
    for (const line of lines) {
      const previous = new Set(invalidTies(line));
      const after = line.map(event => event.kind === "note" && event.hit === hit.id
        ? { ...event, midi: hit.midi } : event);
      if (invalidTies(after).some(id => !previous.has(id))) {
        throw new Error("A nova chave de som romperia uma ligadura. Confira as técnicas ligadas antes de prosseguir.");
      }
    }
  }
}

function plan(p: Project, partId: string, edit: KitEdit) {
  const { source, part } = findProfile(p, partId);
  const kit = [...(source.kit ?? [])];
  const id = edit.action === "remove" ? edit.id : edit.hit.id;
  const index = kit.findIndex(hit => hit.id === id);
  const existing = kit[index];
  if (edit.action === "add" && existing) throw new Error("Já existe uma técnica com esse identificador.");
  if (edit.action !== "add" && !existing) throw new Error("A técnica não faz parte deste mapa.");
  const linked: Note[] = [];
  if (existing) for (const staff of [part, ...(part.staves ?? [])]) {
    for (const bar of staff.measures) for (const voice of bar.voices) for (const event of voice.events) {
      if (event.kind === "note" && event.hit === id) linked.push(event);
    }
  }
  if (edit.action === "remove") {
    if (linked.length) throw new Error("Esta técnica está vinculada a golpes já escritos na parte.");
    kit.splice(index, 1);
  } else if (edit.action === "add") {
    kit.push(edit.hit);
  } else {
    kit[index] = edit.hit;
  }
  const profile = withKit(source, kit);
  const hit = profile.kit!.find(item => item.id === id);
  const changed = !existing || !hit || !equivalent(existing, hit);
  const requiresConfirmation = !!(linked.length && existing && hit &&
    (existing.midi !== hit.midi || existing.head !== hit.head || existing.line !== hit.line));
  if (linked.length && hit && existing?.midi !== hit.midi) checkTies(part, hit);
  const preview: KitPreview = { profile, linked: linked.length, changed, requiresConfirmation };
  return { part, source, linked, hit, preview };
}

/** O perfil da prévia é uma cópia validada. Nenhuma nota ou voz é criada. */
export function previewKit(p: Project, partId: string, edit: KitEdit): KitPreview {
  return plan(p, partId, edit).preview;
}

/** Aplica na cópia de trabalho da ação. A revisão pertence ao editor.
 * O perfil anterior permanece disponível para todas as outras partes. */
export function saveKit(p: Project, partId: string, edit: KitEdit, confirmed = false): Instrument {
  const { part, source, linked, hit, preview } = plan(p, partId, edit);
  if (!preview.changed) throw new Error("Altere a técnica antes de salvar o mapa.");
  if (preview.requiresConfirmation && !confirmed) {
    throw new Error("Confirme a atualização dos golpes já escritos nesta parte.");
  }
  const next = { ...preview.profile, id: crypto.randomUUID() };
  const voices = Math.max(...next.kit!.map(item => item.voice ?? 1));
  for (const staff of [part, ...(part.staves ?? [])]) ensureVoice(p, staff.id, voices);
  if (hit && preview.requiresConfirmation) for (const note of linked) remap(note, hit);
  const shared = p.score.parts.some(other => other !== part && other.instrumentId === source.id);
  if (shared) p.instruments.push(next);
  else p.instruments[p.instruments.indexOf(source)] = next;
  part.instrumentId = next.id;
  return next;
}
