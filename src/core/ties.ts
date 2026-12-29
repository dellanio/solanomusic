import type { MusicEvent } from "./model";
import { sum, type Fraction } from "./time";

type Kind = "tie" | "slur";
type Attack = { id: string; midi: number; start: Fraction; duration: Fraction };

function pitches(event: MusicEvent) {
  return event.kind === "note" ? [...new Set([event.midi, ...(event.extra ?? [])])] : [];
}

function compatible(a: MusicEvent, b: MusicEvent | undefined, kind: Kind) {
  if (!b || a.id === b.id || a.kind !== "note" || b.kind !== "note") return false;
  return kind === "slur" || pitches(a).some((pitch) => pitches(b).includes(pitch));
}

/** A ligação nasce em a e se estende ao próximo evento da mesma voz. */
export function connect(a: MusicEvent, b: MusicEvent, kind: Kind): MusicEvent {
  if (!compatible(a, b, kind)) {
    throw new Error(
      kind === "tie"
        ? "Selecione duas notas consecutivas com altura comum."
        : "Selecione duas notas consecutivas.",
    );
  }
  const other = a.marks?.filter((mark) => mark !== "tie" && mark !== "slur") ?? [];
  return { ...a, marks: [...other, kind] };
}

export function invalidTies(events: readonly MusicEvent[]): string[] {
  const kinds: Kind[] = ["tie", "slur"];
  return events
    .filter((event, index) =>
      kinds.some((kind) => event.marks?.includes(kind) && !compatible(event, events[index + 1], kind)),
    )
    .map((event) => event.id);
}

/** Eventos em ordem contínua de uma voz, inclusive pausas e barras de compasso. */
export function collectAttacks(events: readonly MusicEvent[]): Attack[] {
  const attacks: Attack[] = [];
  let pending = new Map<number, Attack>();
  let start: Fraction = [0, 1];
  for (const event of events) {
    const next = new Map<number, Attack>();
    for (const midi of pitches(event)) {
      let attack = pending.get(midi);
      if (attack) {
        attack.duration = sum([attack.duration, event.duration]);
      } else {
        attack = { id: event.id, midi, start, duration: event.duration };
        attacks.push(attack);
      }
      if (event.marks?.includes("tie")) next.set(midi, attack);
    }
    pending = next;
    start = sum([start, event.duration]);
  }
  return attacks;
}
