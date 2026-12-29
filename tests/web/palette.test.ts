import { describe, expect, test } from "vitest";
import { byId, categories, commands, searchCommands } from "../../src/web/catalog";

describe("catálogo das paletas", () => {
  test("cada comando tem destino único, nome acessível e desenho", () => {
    expect(commands.length).toBeGreaterThan(100);
    expect(byId.size).toBe(commands.length);
    for (const entry of commands) {
      expect(entry.label.trim()).toBeTruthy();
      expect(entry.glyph.trim()).toBeTruthy();
      expect(categories).toContain(entry.category);
      expect(entry.id).toBe(entry.kind === "mark" ? entry.value : entry.kind + "-" + entry.value);
    }
    for (const kind of [
      "duration",
      "mode",
      "dots",
      "voice",
      "accidental",
      "clef",
      "key",
      "meter",
      "bar",
      "mark",
      "text",
      "action",
    ]) {
      expect(commands.some((item) => item.kind === kind)).toBe(true);
    }
  });

  test("pesquisa entre abas por termos, grafia aproximada e abreviações", () => {
    for (const [input, id] of [
      ["  sEmINiMa ", "duration-4"],
      ["anacruze", "action-pickup"],
      ["clave fa", "clef-bass"],
      ["prolongamento", "tie"],
      ["Ligadura de EXPRESSÃO", "slur"],
      ["fortissimo", "ff"],
      ["#", "accidental-#"],
      ["1/128", "duration-128"],
      ["sfz", "sfz"],
      ["segno", "segno"],
      ["sustenido duplo", "accidental-##"],
      ["fermata", "fermata"],
      ["ritornelo", "bar-repeatStart"],
    ] as const) {
      expect(searchCommands(input)[0]?.id, input).toBe(id);
    }
    expect(searchCommands("xyzabcd")).toEqual([]);
    expect(searchCommands("   ")).toEqual(commands);
  });

  test("preserva todas as intensidades e distingue expressão e prolongamento", () => {
    for (const id of ["pppp", "ppp", "pp", "p", "mp", "mf", "f", "ff", "fff", "ffff", "sfz", "fp"]) {
      expect(byId.get(id)?.category).toBe("Dinâmica");
    }
    expect(byId.get("tie")?.label).not.toBe(byId.get("slur")?.label);
    expect(commands.filter((item) => item.kind === "duration").map((item) => Number(item.value))).toEqual([
      1, 2, 4, 8, 16, 32, 64, 128, 0.5,
    ]);
  });
});
