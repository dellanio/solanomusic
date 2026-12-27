import { expect, test } from "vitest";
import { analyzeChord, transposeChord } from "../../src/core/harmony";

test("SM-19: transpõe a fundamental e o baixo nas duas nomenclaturas", () => {
  expect(transposeChord("D/F#", 2)).toBe("E/G#");
  expect(transposeChord("Ré/Fá♯", 2)).toBe("Mi/Sol♯");
  expect(transposeChord("Ré/Fá sustenido", 2)).toBe("Mi/Sol sustenido");
  expect(transposeChord("Solm7/Si♭", -2)).toBe("Fám7/Lá♭");
});

test("mantém extensões, baixo, espaços e grafia original nas oitavas", () => {
  expect(transposeChord("  Bbmaj7(#11)/D ", 5)).toBe("  Ebmaj7(#11)/G ");
  expect(transposeChord("C6/9/E", 2)).toBe("D6/9/F#");
  expect(transposeChord("Ebsus4", 12)).toBe("Ebsus4");
  expect(transposeChord("Am7(b5)", -2)).toBe("Gm7(b5)");
  expect(transposeChord("F#m7", -13)).toBe("Fm7");
});

test("sinaliza texto livre sem alterá-lo nem transpor apenas parte da cifra", () => {
  for (const text of ["Cuidado", "D/voz", "C7(", "C7 / entrada", "rit.", "N.C."]) {
    expect(analyzeChord(text, 2)).toEqual({ text, review: true });
  }
  expect(analyzeChord("F7", 2)).toEqual({ text: "G7", review: false });
  expect(() => transposeChord("C", 0.2)).toThrow(RangeError);
});
