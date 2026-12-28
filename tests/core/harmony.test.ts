import { expect, test } from "vitest";
import { analyzeChord, parseChord, transposeChord } from "../../src/core/harmony";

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

test.each([
  ["Re\u0301/Fa\u0301♯", "Mi/Sol♯"],
  ["RÉ7/FÁ♯", "MI7/SOL♯"],
  ["D♮m7/F♯", "E♮m7/G♯"],
  ["Ré bequadro/Fá sustenido", "Mi bequadro/Sol sustenido"],
  ["C𝄪7/B𝄫", "E7/B"],
  ["D##/Fbb", "F#/F"],
  ["Dó♯♯m/Sol♭♭", "Mim/Sol"],
  ["Dm7(♭5) / A♭", "Em7(♭5) / B♭"],
  ["Sol7(♭9,#11) / Si♭", "Lá7(♭9,#11) / Dó"],
  ["Fadd9/G", "Gadd9/A"],
])("SM-19 · preserva a grafia de %s e transpõe fundamental e baixo", (source, expected) => {
  expect(parseChord(source)).toMatchObject({ original:source });
  expect(analyzeChord(source, 12)).toEqual({ text:source, review:false });
  expect(analyzeChord(source, 2)).toEqual({ text:expected, review:false });
});

test("SM-19 · acidentes duplos pertencem à nota e sinais incompatíveis pedem revisão", () => {
  expect(parseChord("D##7/Fbb")).toMatchObject({ root:"D##", bass:"Fbb", tensions:["7"] });
  for (const text of ["C♮♯", "D♯♭/F", "Ré bequadro/voz", "IV/V"]) {
    expect(analyzeChord(text, 2)).toEqual({ text, review:true });
  }
});
