import { expect, test } from "vitest";
import { beatAt, pitchAt, restDurations, spellPitch, writtenDuration } from "../../src/web/engrave";

test("SM-09: o tempo 3 mantém a posição racional a 100%, a 200% e após redistribuir a pauta", () => {
  for (const width of [190, 120]) {
    for (const zoom of [1, 2]) {
      const x = (18 + width * 0.51) * zoom;
      expect(beatAt(x, 18 * zoom, (18 + width) * zoom, [4, 4])).toEqual([1, 2]);
    }
  }
  expect(beatAt(50, 0, 100, [6, 8])).toEqual([3, 8]);
  expect(beatAt(100, 0, 100, [3, 4])).toEqual([1, 2]);
});

test("clave, armadura e intervalo entre linhas determinam a altura no clique", () => {
  expect(pitchAt(80, 80, 10, "treble", "C")).toBe(64);
  expect(pitchAt(75, 80, 10, "treble", "G")).toBe(66);
  expect(pitchAt(40, 80, 10, "treble", "C")).toBe(77);
  expect(pitchAt(80, 80, 10, "bass", "C")).toBe(43);
  expect(pitchAt(60, 80, 10, "alto", "C")).toBe(60);
});

test("grafia respeita o acidente solicitado e prefere o lado da armadura", () => {
  expect(spellPitch(61, "C").key).toBe("c#/4");
  expect(spellPitch(61, "F").key).toBe("db/4");
  expect(spellPitch(61, "C", "b").key).toBe("db/4");
  expect(spellPitch(60, "C", "#").key).toBe("b#/3");
  expect(spellPitch(65, "G").sign).toBe("n");
  expect(spellPitch(66, "G").sign).toBe("");
  expect(spellPitch(60, "C", "n").sign).toBe("n");
  expect(spellPitch(65, "C#")).toEqual({ key: "e#/4", sign: "" });
  expect(spellPitch(59, "Gb")).toEqual({ key: "cb/4", sign: "" });
});

test("uma pausa irregular conserva o pulso na divisão em figuras convencionais", () => {
  expect(restDurations([0, 1], [5, 8])).toEqual([
    [1, 2],
    [1, 8],
  ]);
  expect(restDurations([3, 8], [5, 8])).toEqual([
    [1, 8],
    [1, 2],
  ]);
  expect(restDurations([3, 16], [13, 16])).toEqual([
    [1, 16],
    [1, 4],
    [1, 2],
  ]);
  expect(restDurations([0, 1], [3, 4])).toEqual([[3, 4]]);
});

test("a duração visual usa pontos ou a figura da quiáltera sem arredondar os dados musicais", () => {
  expect(writtenDuration([1, 1])).toEqual({ value: "1", dots: 0 });
  expect(writtenDuration([3, 8])).toEqual({ value: "4", dots: 1 });
  expect(writtenDuration([7, 32])).toEqual({ value: "8", dots: 2 });
  expect(writtenDuration([1, 12], 3)).toEqual({ value: "8", dots: 0 });
});
