import { expect, test } from "vitest";
import { collectAttacks } from "../../../src/core/ties";
import * as profiles from "../../../src/core/instruments/profile";
import * as kit from "../../../src/core/instruments/kit";
import * as tab from "../../../src/core/instruments/tab";

const { catalog, profile, validateProfile, instrumentSchema, searchProfiles } = profiles;
const checkRange = Reflect.get(profiles, "checkRange");
const hitByInput = Reflect.get(kit, "hitByInput");
const coursePitches = Reflect.get(tab, "coursePitches");
const validateTab = Reflect.get(tab, "validateTab");
const setExtraTab = Reflect.get(tab, "setExtraTab");

test("os perfis P0 indicam intervalo de escrita, nomes alternativos e limites de extensão", () => {
  for (const p of catalog) {
    expect(p).toMatchObject({
      writtenDiatonic: expect.any(Number), aliases: expect.any(Array),
      clefs: expect.arrayContaining([p.clef]), absoluteLow: expect.any(Number), absoluteHigh: expect.any(Number),
    });
  }
  for (const [id, chromatic, diatonic] of [
    ["flute", 0, 0], ["clarinet", 2, 1], ["alto", 9, 5], ["horn", 7, 4],
    ["guitar", 12, 7], ["tenor", 14, 8], ["piccolo", -12, -7],
  ] as const) {
    expect(profile(id)).toMatchObject({ writtenOffset: chromatic, writtenDiatonic: diatonic });
  }
  expect(profile("cello")).toMatchObject({ clefs: expect.arrayContaining(["tenor", "bass"]) });
  expect(searchProfiles("sanfona")).toContainEqual(expect.objectContaining({ id: "accordion" }));
  expect(searchProfiles("mandolin")).toContainEqual(expect.objectContaining({ id: "bandolim" }));
  expect(profile("viola-caipira")).toMatchObject({ region: "Brasil", variant: expect.any(String) });
});

test("limites absolutos e sugeridos dão diagnósticos diferentes e aceitam variantes pessoais", () => {
  const p = { ...profile("flute"), low: 62, high: 85, absoluteLow: 60, absoluteHigh: 96,
    aliases: ["Flauta de estudo"], variant: "Iniciante", region: "Brasil" };
  expect(checkRange?.(p, 61)).toBe("warning");
  expect(checkRange?.(p, 85)).toBe("inside");
  expect(checkRange?.(p, 97)).toBe("outside");
  expect(validateProfile(JSON.parse(JSON.stringify(p)))).toEqual(p);
  for (const invalid of [
    { absoluteLow: 63 }, { absoluteHigh: 83 }, { clefs: ["bass"] }, { clefs: ["treble", "treble"] },
    { writtenDiatonic: 1.5 }, { aliases: [""] }, { region: " " }, { pairs: [0] },
  ]) expect(instrumentSchema.safeParse({ ...p, ...invalid }).success).toBe(false);
});

test("cada ordem conserva a referência melódica e o intervalo da corda parceira", () => {
  const p = profile("viola-caipira");
  expect(coursePitches?.(p, { string: 1, fret: 0 })).toEqual([64, 64]);
  expect(coursePitches?.(p, { string: 5, fret: 0 })).toEqual([47, 59]);
  tab.retune(p, [], 5, 45, "position");
  expect(coursePitches?.(p, { string: 5, fret: 2 })).toEqual([47, 59]);
  expect(coursePitches?.(profile("bandolim"), { string: 4, fret: 0 })).toEqual([55, 55]);
  expect(coursePitches?.(profile("guitar"), { string: 1, fret: 0 })).toEqual([64]);
  for (const pairs of [[0], [0, 0, 0, 7, 12]]) {
    expect(instrumentSchema.safeParse({ ...p, pairs }).success).toBe(false);
  }
});

test("M07 preserva dedos diferentes para as alturas de um acorde, sem duplicar ataques", () => {
  const p = profile("guitar");
  const n = { id: "acorde", kind: "note" as const, midi: 64, extra: [45, 59],
    start: [0, 1] as const, duration: [1, 4] as const, tab: { string: 1, fret: 0 } };
  setExtraTab?.(p, n, 0, { string: 6, fret: 5 });
  expect(n).toMatchObject({ extraTabs: [{ string: 6, fret: 5 }, null] });
  tab.retune(p, [n], 6, 38, "pitch");
  expect(n).toMatchObject({ midi: 64, extra: [45, 59], extraTabs: [{ string: 6, fret: 7 }, null] });
  tab.changeCapo(p, [n], 2, "position");
  expect(n).toMatchObject({ midi: 66, extra: [47, 59] });
  expect(collectAttacks([n]).map(a => a.midi)).toEqual([66, 47, 59]);
  setExtraTab?.(p, n, 0, null);
  expect(n.extra).toEqual([47, 59]);
});

test("rejeita reutilização de corda, TAB órfã, altura divergente e desafinação parcial", () => {
  const p = profile("tenor-guitar"), n = { id: "t", midi: 69, tab: { string: 1, fret: 0 },
    extra: [48], extraTabs: [{ string: 4, fret: 0 }] };
  expect(() => validateTab?.(p, n)).not.toThrow();
  for (const change of [
    { extraTabs: [] }, { extra: [49] }, { extra: [69], extraTabs: [{ string: 1, fret: 0 }] },
    { hit: "caixa" }, { extra: [] },
  ]) expect(() => validateTab?.(p, { ...n, ...change })).toThrow();
  const before = structuredClone({ p, n });
  expect(() => tab.retune(p, [n], 4, 50, "pitch")).toThrow();
  expect(() => tab.setTab(p, n, { string: 4, fret: 5 })).toThrow();
  expect(() => setExtraTab?.(p, n, 1, null)).toThrow();
  expect({ p, n }).toEqual(before);
});

test("entrada MIDI pode diferir da saída e a técnica dá a voz e a haste", () => {
  const p = { ...profile("kit"), kit: [
    { id: "a", name: "Bumbo", line: 1, head: "normal" as const, midi: 36, input: 60, voice: 2, stem: "down" as const },
    { id: "b", name: "Aro", line: 3, head: "X" as const, midi: 37 },
  ] };
  expect(hitByInput?.(p, 60)).toMatchObject({ midi: 36, voice: 2 });
  expect(hitByInput?.(p, 37)).toMatchObject({ id: "b" });
  expect(() => hitByInput?.(p, 36)).toThrow();
  const n = { midi: 60 };
  kit.setHit(p, n, "a");
  expect(n).toMatchObject({ hit: "a", midi: 36, stem: "down" });
  for (const change of [{ input: 37 }, { voice: 0 }, { voice: 5 }, { input: 128 }, { stem: "auto" }]) {
    expect(instrumentSchema.safeParse({ ...p, kit: [{ ...p.kit[0], ...change }, p.kit[1]] }).success).toBe(false);
  }
  for (const entry of catalog.filter(item => item.percussion)) {
    for (const hit of entry.kit!) {
      expect(hit).toMatchObject({ input: expect.any(Number), voice: expect.any(Number), stem: expect.any(String) });
    }
  }
});
