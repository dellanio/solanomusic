import { expect, test } from "vitest";
import { readProject, writeProject } from "../../../src/core/archive";
import { profile as currentProfile } from "../../../src/web/music";
import ensemble from "../../fixtures/ensemble.json";
import list from "../../../tools/documentacao/catalogo.json";

const modules = import.meta.glob<Record<string, any>>("../../../src/core/instruments/*.ts", { eager: true });
const api = modules["../../../src/core/instruments/profile.ts"];
const profile = api?.profile ?? currentProfile;

const instrument = {
  id: "personalizado", name: "Instrumento da turma", writtenOffset: 7,
  clef: "bass", lines: 5, low: 36, high: 84, sound: "none",
};

test("SM-36 conserva um perfil pessoal sem amostra junto dos instrumentos antigos de F02", async () => {
  const project = { ...ensemble, instruments: [...ensemble.instruments, instrument] };
  const reopened = readProject(await writeProject(project));
  await expect(reopened).resolves.toEqual({ status: "ok", project });
  expect(api?.soundFallback(instrument)).toMatch(/sem áudio|somente notação/i);
  expect(api?.soundFallback(profile("clarinet"))).toMatch(/s[ií]ntese|sint[eé]tic/i);
});

test("os 66 P0 reabrem com dados de escrita, extensão, família e substituto", async () => {
  const expected = list.filter(group => group.prioridade === "P0")
    .flatMap(group => group.candidatos.map(name => ({ family: group.familia, name })));
  const catalog = api?.catalog ?? [];
  expect(catalog).toHaveLength(66);
  for (const item of expected) {
    const p = profile(item.name);
    expect(p).toMatchObject({ ...item, version: 1, clef: expect.any(String), lines: expect.any(Number),
      abbr: expect.any(String), low: expect.any(Number), high: expect.any(Number), sound: "synth" });
    expect(profile(p.id)).toEqual(p);
    expect(p.low).toBeLessThanOrEqual(p.high);
    expect(api?.validateProfile(p)).toEqual(p);
  }
  const project = { ...ensemble, instruments: [...catalog, ensemble.instruments[4]] };
  expect(await readProject(await writeProject(project))).toEqual({ status: "ok", project });
});

test("o índice distingue os 128 P1 dos P0 e não reutiliza IDs", () => {
  const candidates = api?.candidates ?? [];
  expect(candidates).toHaveLength(194);
  expect(new Set(candidates.map((p: { id: string }) => p.id)).size).toBe(194);
  for (const group of list) {
    for (const name of group.candidatos) {
      expect(candidates).toContainEqual(expect.objectContaining({
        family: group.familia, name, priority: group.prioridade,
      }));
    }
  }
  expect(() => api?.profile("Teremim")).toThrow();
});

test.each([
  ["clarinet", 2], ["alto", 9], ["tenor", 14], ["trumpet", 2], ["flute", 0],
  ["bass", 12], ["guitar", 12], ["piano", 0], ["cello", 0], ["violin", 0], ["voice", 0], ["kit", 0],
] as const)("mantém o ID antigo %s e o intervalo de escrita", (id, writtenOffset) => {
  expect(profile(id)).toMatchObject({ id, writtenOffset, version: 1 });
});

test("a busca reconhece acentos ausentes, sinônimos e nomes anteriores", () => {
  for (const query of ["sax alto", "saxofone alto", "ALTO SAX", "Sax alto em Mi♭"]) {
    expect(api?.searchProfiles(query)).toContainEqual(expect.objectContaining({ id: "alto" }));
  }
  expect(profile("trompa em fa")).toMatchObject({ writtenOffset: 7 });
  expect(api?.searchProfiles("inexistente")).toEqual([]);
});

test("editar uma cópia não muda a afinação nem os golpes do catálogo", () => {
  const guitar = profile("guitar"), kit = profile("kit");
  expect(guitar.strings).toHaveLength(6);
  guitar.strings[5] = 38;
  kit.kit[0].name = "Variante";
  expect(profile("guitar").strings[5]).toBe(40);
  expect(profile("kit").kit[0].name).not.toBe("Variante");
});

test("recusa perfis incoerentes e dados alheios ao contrato", () => {
  for (const invalid of [
    { name: " " }, { id: "inválido!" }, { owner: "x" }, { version: 0 }, { low: 85 },
    { high: 128 }, { lines: 0 }, { writtenOffset: 0.5 }, { program: -1 }, { program: 128 },
    { strings: [] }, { strings: [40, -1], frets: 20 }, { frets: 12 }, { capo: 2 },
    { strings: [40], frets: 12, capo: 13 }, { strings: [40], frets: 12, percussion: true },
  ]) {
    expect(api?.instrumentSchema.safeParse({ ...instrument, ...invalid }).success).toBe(false);
  }
});
