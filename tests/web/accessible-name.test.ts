import { expect, test } from "vitest";
import { withVisible } from "../../src/web/accessibleName";

test.each([
  ["Andamento", "96 bpm", "Andamento, 96 bpm"],
  ["Tercina", "3", "Tercina, 3"],
  ["Clave de Dó na 3ª linha", "3", "Clave de Dó na 3ª linha, 3"],
  ["Selecionar Flauta transversal", "Fl.", "Selecionar Flauta transversal, Fl."],
  ["Organizar página", "Página 1 de 2", "Organizar página, Página 1 de 2"],
])("SM-57 · %s recebe o texto visível %s no nome acessível", (action, visible, name) => {
  expect(withVisible(action, visible)).toBe(name);
});

test.each([
  ["Selecionar Flauta transversal", "Flauta transversal"],
  ["Conta e sincronização", "Conta"],
  ["Exportar", "Exportar"],
  ["Acento", "\uE4A0"],
  ["Renomear partitura", ""],
])("SM-57 · %s não repete %j", (action, visible) => {
  expect(withVisible(action, visible)).toBe(action);
});
