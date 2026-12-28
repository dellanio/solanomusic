// Controle sintético a 96 pulsos por semínima. Na primeira barra há
// uma tercina, um baixo sustentado e um acorde no canal de percussão.
// O ataque de 383 pulsos deve cruzar a barra quando for para a grade.
export function hands(type: 0 | 1, at = 383) {
  function track(...body: number[]) {
    return [77, 84, 114, 107, 0, 0, 0, body.length + 4, ...body, 0, 255, 47, 0];
  }
  const wait = at - 96;
  return Uint8Array.from([
    77, 84, 104, 100, 0, 0, 0, 6, 0, type, 0, type + 1, 0, 96,
    ...(type ? track(0, 255, 81, 3, 7, 161, 32) : []),
    ...track(
      0, 144, 48, 77, 0, 144, 60, 77, 0, 153, 38, 77, 0, 153, 76, 77,
      32, 128, 60, 0, 0, 137, 38, 0, 0, 137, 76, 0, 0, 144, 60, 77,
      32, 128, 60, 0, 0, 144, 60, 77, 32, 128, 60, 0,
      128 + (wait >> 7), wait & 127, 144, 60, 77,
      416 - at, 128, 60, 0, 64, 128, 48, 0,
    ),
  ]);
}
