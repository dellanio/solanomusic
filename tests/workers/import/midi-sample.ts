/** Pulsos sintéticos em 96 PPQ. Cada controle cabe em uma faixa curta. */
export function midiSample(format: 0 | 1, metadata: number[] = [], tail = 0) {
  const track = (body: number[], end: number) => {
    const delta = end < 128 ? [end] : [129, end - 128];
    const data = [...body, ...delta, 255, 47, 0];
    return [77, 84, 114, 107, 0, 0, 0, data.length, ...data];
  };
  const notes = [
    0, 144, 62, 77, 32, 62, 0,
    0, 62, 77, 32, 62, 0,
    0, 62, 77, 32, 62, 0,
  ];
  const chunks = format === 1 ? [track(metadata, 96 + tail), track(notes, tail)] : [track([...metadata, ...notes], tail)];
  return Uint8Array.from([77, 84, 104, 100, 0, 0, 0, 6, 0, format, 0, chunks.length, 0, 96, ...chunks.flat()]);
}
