import { expect, test } from "vitest";
import { placePalette } from "../../src/web/Palette";

test("encaixe a 24 px coincide com os botões de posição", () => {
  const bounds = { width: 1200, height: 760, panelWidth: 280, panelHeight: 550 };
  expect(placePalette({ x: 24, y: 150 }, bounds, true)).toBe("left");
  expect(placePalette({ x: 896, y: 200 }, bounds, true)).toBe("right");
  expect(placePalette({ x: 25, y: 150 }, bounds, true)).toEqual({ x: 25, y: 150 });
  expect(placePalette({ x: 895, y: 150 }, bounds, true)).toEqual({ x: 895, y: 150 });
});

test("a janela flutuante nunca perde a alça em uma mudança de largura", () => {
  const bounds = { width: 950, height: 600, panelWidth: 252, panelHeight: 418 };
  expect(placePalette({ x: 1260, y: 320 }, bounds, false)).toEqual({ x: 690, y: 174 });
  expect(placePalette({ x: -240, y: -60 }, bounds, false)).toEqual({ x: 8, y: 8 });
});
