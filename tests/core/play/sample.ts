import type { Measure } from "../../../src/core/model";
import { createScore } from "../../../src/web/music";

/** Uma altura distinta por compasso para ler a ordem diretamente no arquivo. */
export function example(count: number) {
  const p = createScore("Ordem", "piano", count);
  const part = p.score.parts[0]!;
  const measures = part.measures;
  for (const [i, m] of measures.entries()) {
    m.voices = [{ id: "v" + i, events: [
      { id: "n" + i, kind: "note", midi: 60 + i, start: [0, 1], duration: [1, 1] },
    ] }];
  }
  return { p, part, measures };
}

export function signs(measure: Measure, ...marks: string[]) {
  measure.voices[0]!.events[0]!.marks = marks;
}

/** Lê eventos do trecho SMF 1 usado nos testes. Não interpreta a partitura. */
export function messages(bytes: Uint8Array) {
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  let position = 14;
  function vlq() {
    let value = 0;
    for (let i = 0; i < 4; i++) {
      const b = data.getUint8(position++);
      value = value * 128 + (b & 127);
      if (b < 128) return value;
    }
    throw new Error("Delta MIDI inválido");
  }
  return Array.from({ length: data.getUint16(10) }, () => {
    const end = position + 8 + data.getUint32(position + 4);
    position += 8;
    let tick = 0;
    const events: { tick: number; status: number; type: number; data: number[] }[] = [];
    while (position < end) {
      tick += vlq();
      const status = data.getUint8(position++);
      const type = status === 255 ? data.getUint8(position++) : -1;
      const size = status === 255 ? vlq() : status >> 4 === 12 ? 1 : 2;
      events.push({ tick, status, type, data: Array.from(bytes.slice(position, position + size)) });
      position += size;
    }
    if (position !== end) throw new Error("Comprimento da faixa inválido");
    return events;
  });
}
