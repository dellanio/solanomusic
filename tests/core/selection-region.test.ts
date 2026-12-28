import { describe, expect, it } from "vitest";
import { parseProject, type Project } from "../../src/core/archive";
import { staffs, type MusicEvent, type Voice } from "../../src/core/model";
import { previewRegion, type Place, type RegionSelection } from "../../src/core/selection/region";
import { collectAttacks } from "../../src/core/ties";
import { fraction, sum, type Fraction } from "../../src/core/time";
import ensemble from "../fixtures/ensemble.json";
import { expandRoute } from "../../src/core/play/route";
import { createScore } from "../../src/web/music";

const line = (p: Project, n: number) => staffs(p.score)[n]!;
const voice = (p: Project, n = 0, index = 0, v = 0) => line(p, n).measures[index]!.voices[v]!;
const at = (index: number, n = 0, d = 1): Place => ({ index, at: fraction(n, d) });
const target = (p: Project, n = 1, place = at(0), voice = 0) => ({ staffId: line(p, n).id, voice, ...place });
const area = (p: Project, from = at(0), to = at(0, 1)): RegionSelection =>
  ({ staffId: line(p, 0).id, voice: 0, from, to });

function fill(v: Voice, keys = [60, 60, 60, 60]) {
  const notes = keys.map((midi, i) => ({
    kind: "note" as const, id: v.id + "-" + i, midi, start: fraction(i, keys.length),
    duration: fraction(1, keys.length),
  }));
  v.events = notes;
  return v.events as Extract<MusicEvent, { kind: "note" }>[];
}
function sample() {
  const p = createScore("Região", ["clarinet", "piano"], 3);
  fill(voice(p));
  return p;
}
function assertGrid(p: Project) {
  expect(parseProject(p)).toEqual(p);
  for (const staff of staffs(p.score)) for (const m of staff.measures) for (const v of m.voices) {
    expect(sum(v.events.map(e => e.duration))).toEqual(m.pickup ?? fraction(...m.meter));
  }
}
function group(p: Project, count: 3 | 5) {
  const v = voice(p);
  const first = v.events[1]!;
  const ratio = { actual: 5, normal: 4, unit: 16 };
  v.events.splice(1, 1, ...Array.from({ length: count }, (_, i): MusicEvent => {
    const base = { id: first.id + "-" + i, tuplet: "grupo", start: fraction(count + i, 4 * count),
      duration: fraction(1, 4 * count), ...(count === 5 && { ratio }) };
    return i === 1 ? { ...base, kind: "rest", hidden: false } : { ...base, kind: "note", midi: 60 };
  }));
}

describe("M05 · numeração impressa e posição na grade", () => {
  it("mostra as referências, inclusive zero, sem trocar índices de início, fim ou destino", () => {
    const p = sample();
    for (const staff of staffs(p.score)) {
      staff.measures[1]!.startNumber = 0;
      staff.measures[2]!.startNumber = 42;
    }
    fill(voice(p, 0, 1));
    const region = area(p, at(1), at(1, 1));
    const copy = previewRegion(p, region, { kind: "copy", target: target(p, 2, at(2)) });
    expect(copy.summary).toContain("c. 0 (posição 2) em 0/1 até c. 0 (posição 2) em 1/1");
    expect(copy.summary).toContain("→ c. 42 (posição 3)");
    expect(voice(copy.project, 2, 2).events[0]).toMatchObject({ midi: 60 });
    const remove = previewRegion(p, region, { kind: "remove", through: 2 });
    expect(remove.summary).toContain("até o fim do c. 42 (posição 3)");
  });

  it("identifica a posição impressa no erro de fração sem mudar a seleção", () => {
    const p = sample();
    for (const staff of staffs(p.score)) staff.measures[0]!.startNumber = 8;
    expect(() => previewRegion(p, area(p, at(0), at(0, 3, 2)), { kind: "erase" }))
      .toThrow(/compasso 8 \(posição 1\)/i);
  });
});

describe("M05 · recorte exato e cópia entre vozes", () => {
  it.each([3, 5] as const)("leva o segundo tempo com %i eventos e uma pausa para a quarta voz do piano", count => {
    const p = sample();
    group(p, count);
    const before = structuredClone(p);
    const result = previewRegion(p, area(p, at(0, 1, 4), at(0, 1, 2)), {
      kind: "copy", target: target(p, 2, at(1, 1, 4), 3),
    });
    expect(p).toEqual(before);
    expect(result.duration).toEqual([1, 4]);
    expect(result.requiresConfirmation).toBe(false);
    expect(result.project.score.revision).toBe(p.score.revision);
    const dest = voice(result.project, 2, 1, 3);
    expect(result.voiceId).toBe(dest.id);
    expect(result.start).toEqual([1, 4]);
    const grouped = dest.events.slice(1, -1);
    expect(grouped).toHaveLength(count);
    expect(grouped[1]!.kind).toBe("rest");
    expect(grouped[0]!.duration).toEqual([1, 4 * count]);
    expect(grouped[0]!.tuplet).toBeTruthy();
    expect(grouped[0]!.tuplet).not.toBe("grupo");
    expect(new Set(grouped.map(e => e.tuplet)).size).toBe(1);
    expect(grouped[0]!.ratio).toEqual(voice(p).events[1]!.ratio);
    expect(voice(result.project, 2, 1, 2)).toEqual(voice(p, 2, 1, 2));
    assertGrid(result.project);
  });

  it("exige decisão quando o trecho recorta uma quiáltera. Manter só as durações é explícito", () => {
    const p = sample();
    group(p, 5);
    const cut = area(p, at(0, 3, 10), at(0, 9, 20));
    const action = { kind: "copy" as const, target: target(p) };
    expect(() => previewRegion(p, cut, action)).toThrow(/quiáltera/i);
    const result = previewRegion(p, cut, { ...action, detachGroups: true });
    expect(result.requiresConfirmation).toBe(true);
    expect(result.warnings.join(" ")).toMatch(/quiáltera/i);
    expect(voice(result.project, 1).events.slice(0, 3).every(e => !e.tuplet && !e.ratio)).toBe(true);
    expect(result.duration).toEqual([3, 20]);
    assertGrid(result.project);
  });

  it("impede cortar o grupo do destino, atravessar a barra com ele e exceder o fim da obra", () => {
    const p = sample();
    group(p, 5);
    const source = area(p, at(0, 1, 4), at(0, 1, 2));
    for (const dest of [target(p, 0, at(0, 2, 5)), target(p, 1, at(0, 7, 8))]) {
      expect(() => previewRegion(p, source, { kind: "copy", target: dest })).toThrow(/quiáltera/i);
    }
    expect(() => previewRegion(p, source, { kind: "copy", target: target(p, 1, at(2, 7, 8)) })).toThrow(/fim|ultrapassa/i);
  });

  it("mapeia em bloco dois compassos, duas pautas e duas vozes, mesmo com origem e destino sobrepostos", () => {
    const p = sample();
    for (let s = 0; s < 2; s++) for (let v = 0; v < 2; v++) for (let i = 0; i < 2; i++) {
      fill(voice(p, s, i, v), Array(4).fill(60 + 4 * s + 2 * v + i));
    }
    const result = previewRegion(p, { ...area(p, at(0, 3, 4), at(1, 1, 4)), staffCount: 2, voiceCount: 2 }, {
      kind: "copy", target: target(p, 1, at(0, 3, 4)),
    });
    expect(result.requiresConfirmation).toBe(true);
    expect(result.replaced).toBe(4);
    for (let s = 0; s < 2; s++) for (let v = 0; v < 2; v++) {
      expect(voice(result.project, s + 1, 0, v).events.at(-1)).toMatchObject({ midi: 60 + 4 * s + 2 * v });
      expect(voice(result.project, s + 1, 1, v).events[0]).toMatchObject({ midi: 61 + 4 * s + 2 * v });
      expect(voice(result.project, s + 1, 2, v)).toEqual(voice(p, s + 1, 2, v));
    }
    assertGrid(result.project);
  });

  it("ao atravessar a barra divide a nota sem reataque e sem repetir texto, cifra ou letra", () => {
    const p = sample();
    const n = fill(voice(p), [60])[0]!;
    Object.assign(n, { text: "leve", lyrics: ["a"], chord: "C", extra: [64], grace: [61] });
    const result = previewRegion(p, area(p), { kind: "copy", target: target(p, 1, at(0, 3, 4)) });
    const a = voice(result.project, 1).events.at(-1)!;
    const b = voice(result.project, 1, 1).events[0]!;
    expect(a).toMatchObject({ marks: ["tie"], text: "leve", lyrics: ["a"], chord: "C", duration: [1, 4] });
    expect(b).toMatchObject({ midi: 60, extra: [64], duration: [3, 4] });
    for (const name of ["text", "lyrics", "chord", "grace"]) expect(b).not.toHaveProperty(name);
    expect(collectAttacks([a, b]).map(a => a.duration)).toEqual([[1, 1], [1, 1]]);
    assertGrid(result.project);
  });
});

describe("Camadas, altura real e escrita", () => {
  it("mantém som real por padrão e mostra antes de aplicar o som resultante da escrita", () => {
    const p = sample();
    Object.assign(voice(p).events[0]!, { extra: [64], grace: [62], chord: "C" });
    const source = area(p, at(0), at(0, 1, 4));
    const direct = previewRegion(p, source, { kind: "copy", target: target(p) });
    expect(voice(direct.project, 1).events[0]).toMatchObject({ midi: 60, extra: [64], grace: [62], chord: "C" });
    const kept = previewRegion(p, source, { kind: "copy", target: target(p), pitch: "written" });
    expect(voice(kept.project, 1).events[0]).toMatchObject({ midi: 62, extra: [66], grace: [64], chord: "D" });
    expect(kept.sounds).toContainEqual({ from: 60, to: 62, written: 62 });
    expect(kept.sounds).toContainEqual({ from: 64, to: 66, written: 66 });
  });

  it("cola só texto, versos e dinâmica nas notas existentes, preservando cifra, altura e ataque", () => {
    const p = sample();
    voice(p).lyricLanguages = ["pt-BR"];
    Object.assign(voice(p).events[0]!, { marks: ["mf", "accent"], text: "calmo", lyrics: ["lua"], chord: "C" });
    const dest = fill(voice(p, 1), [51, 52, 53, 54])[0]!;
    Object.assign(dest, { chord: "G7", marks: ["p", "tenuto"] });
    const plan = previewRegion(p, area(p, at(0), at(0, 1, 4)), {
      kind: "copy", target: target(p), layers: ["text", "dynamics"],
    });
    expect(plan.requiresConfirmation).toBe(true);
    expect(voice(plan.project, 1).events[0]).toMatchObject({
      midi: 51, id: dest.id, text: "calmo", lyrics: ["lua"], chord: "G7",
    });
    expect(voice(plan.project, 1).events[0]!.marks?.slice().sort()).toEqual(["mf", "tenuto"]);
    expect(voice(plan.project, 1).lyricLanguages).toEqual(["pt-BR"]);
    assertGrid(plan.project);
  });

  it("colar só notas não apaga a letra e os sinais excluídos do filtro. Uma âncora ausente bloqueia a troca", () => {
    const p = sample();
    const old = fill(voice(p, 1))[0]!;
    Object.assign(old, { chord: "D", lyrics: ["voz"], marks: ["accent", "f"] });
    const plan = previewRegion(p, area(p), { kind: "copy", target: target(p), layers: ["notes"] });
    expect(voice(plan.project, 1).events[0]).toMatchObject({ chord: "D", lyrics: ["voz"], marks: ["accent", "f"] });
    fill(voice(p), [65]);
    Object.assign(voice(p, 1).events[2]!, { text: "manter" });
    expect(() => previewRegion(p, area(p), { kind: "copy", target: target(p), layers: ["notes"] })).toThrow(/âncora|apoio/i);
    expect(() => previewRegion(p, area(p), { kind: "copy", target: target(p), layers: [] })).toThrow(/filtro|camada/i);
  });

  it("aplica só cifras e articulações. Uma letra exige nota de apoio no mesmo instante", () => {
    const p = sample();
    Object.assign(voice(p).events[0]!, { lyrics: ["a"], chord: "G", marks: ["p", "accent"] });
    const act = { kind: "copy" as const, target: target(p) };
    expect(() => previewRegion(p, area(p), { ...act, layers: ["text"] })).toThrow(/âncora|apoio/i);
    fill(voice(p, 1), [65, 65, 65, 65]);
    const plan = previewRegion(p, area(p), { ...act, layers: ["chords", "articulations"] });
    expect(voice(plan.project, 1).events[0]).toMatchObject({ chord: "G", marks: ["accent"], midi: 65 });
    expect(voice(plan.project, 1).events[0]).not.toHaveProperty("lyrics");
  });

  it("refaz a posição física do acorde, impede TAB impossível e não confunde golpe com nota", () => {
    const p = createScore("Cordas", ["clarinet", "guitar"], 2);
    const n = fill(voice(p), [64])[0]!;
    n.extra = [67];
    const plan = previewRegion(p, area(p), { kind: "copy", target: target(p) });
    const copied = voice(plan.project, 1).events[0]!;
    if (copied.kind !== "note") throw new Error("Falta o acorde.");
    expect(copied.tab).toBeTruthy();
    expect(copied.extraTabs?.[0]).toBeTruthy();
    expect(copied.tab?.string).not.toBe(copied.extraTabs?.[0]?.string);
    assertGrid(plan.project);
    n.midi = 12;
    expect(() => previewRegion(p, area(p), { kind: "copy", target: target(p) })).toThrow(/TAB|corda|afinaç/i);
    p.instruments[1] = { id: "guitar", name: "Mapa", writtenOffset: 0, percussion: true };
    expect(() => previewRegion(p, area(p), { kind: "copy", target: target(p) })).toThrow(/percussão|golpe/i);
  });
});

describe("Filtros e estrutura da obra", () => {
  it("copia as notas de uma casa de repetição sem duplicar a casa no destino", () => {
    const p = sample();
    line(p, 0).measures[1]!.bar = "repeatEnd";
    const old = fill(voice(p, 0, 1))[0]!;
    Object.assign(old, { chord: "C7", marks: ["volta1", "accent", "mf"] });
    voice(p, 0, 2).events[0]!.marks = ["volta2"];
    const before = structuredClone(p);
    const plan = previewRegion(p, area(p, at(1), at(1, 1)), {
      kind: "copy", target: target(p), layers: ["notes", "dynamics"],
    });
    expect(voice(plan.project, 1).events[0]).toMatchObject({ midi: 60, marks: ["mf"] });
    expect(voice(plan.project, 1).events[0]).not.toHaveProperty("chord");
    expect(voice(plan.project, 0, 1)).toEqual(voice(p, 0, 1));
    expect(expandRoute(plan.project.score)).toEqual(expandRoute(p.score));
    expect(plan.warnings.join(" ")).toMatch(/salto|casa|repetição/i);
    expect(p).toEqual(before);
  });

  it("colar articulações preserva o programa MIDI e a repetição da voz de destino", () => {
    const p = sample();
    voice(p).events[0]!.marks = ["program:71", "accent", "mf"];
    const next = fill(voice(p, 1))[0]!;
    next.marks = ["program:73", "tenuto", "p", "repeatEnd"];
    const plan = previewRegion(p, area(p), { kind: "copy", target: target(p), layers: ["articulations"] });
    expect(voice(plan.project, 1).events[0]!.marks?.slice().sort()).toEqual(["accent", "p", "program:73", "repeatEnd"]);
    expect(expandRoute(plan.project.score)).toEqual(expandRoute(p.score));
    expect(() => previewRegion(p, area(p), { kind: "copy", target: target(p) })).toThrow(/salto|casa|repetição/i);
  });

  it.each(["sound", "written"] as const)("a bateria legada não se torna altura definida ao colar em %s", pitch => {
    const p = parseProject(ensemble);
    const kit = line(p, 5);
    const drum = { ...area(p), staffId: kit.id };
    const before = structuredClone(p);
    expect(() => previewRegion(p, drum, { kind: "copy", target: target(p), pitch })).toThrow(/golpe|percussão/i);
    expect(() => previewRegion(p, area(p), { kind: "copy", target: target(p, 5), pitch })).toThrow(/golpe|percussão/i);
    expect(p).toEqual(before);
    voice(p, 5).events[0]!.text = "Conjunto";
    const labels = previewRegion(p, drum, { kind: "copy", target: target(p), pitch, layers: ["text"] });
    expect(voice(labels.project, 1).events[0]).toMatchObject({ text: "Conjunto", midi: 60 });
  });
});

describe("Uma revisão, sem perda implícita de tempo ou vínculos", () => {
  it("acentua quatro notas em uma única prévia, sem alterar a revisão ou duplicar sinais", () => {
    const p = sample();
    voice(p).events[0]!.marks = ["accent"];
    const before = structuredClone(p);
    const plan = previewRegion(p, area(p), { kind: "accent" });
    expect(voice(plan.project).events.map(e => e.marks)).toEqual(Array(4).fill(["accent"]));
    expect(plan.project.score.revision).toBe(p.score.revision);
    expect(p).toEqual(before);
    expect(line(plan.project, 1)).toBe(line(p, 1));
  });

  it("mostra quantos ataques serão apagados, preenche com pausa e exige reparo de ligadura que cruza o corte", () => {
    const p = sample();
    voice(p).events[0]!.marks = ["tie"];
    const cut = area(p, at(0, 1, 4), at(0, 1, 2));
    expect(() => previewRegion(p, cut, { kind: "erase" })).toThrow(/ligadura/i);
    const plan = previewRegion(p, cut, { kind: "erase", repairLinks: true });
    expect(plan.replaced).toBe(1);
    expect(plan.requiresConfirmation).toBe(true);
    expect(plan.warnings.join(" ")).toMatch(/ligadura/i);
    expect(voice(plan.project).events[0]!.marks ?? []).not.toContain("tie");
    expect(voice(plan.project).events[1]).toMatchObject({ kind: "rest", start: [1, 4], duration: [1, 4] });
    expect(voice(plan.project).events.at(-1)).toEqual(voice(p).events.at(-1));
    expect(voice(p).events[0]!.marks).toEqual(["tie"]);
    assertGrid(plan.project);
  });

  it("ao remover tempo desloca apenas as vozes indicadas até o limite escolhido e repõe pausas no fim", () => {
    const p = sample();
    fill(voice(p, 0, 1), [67, 68, 69, 70]);
    const old = structuredClone(p);
    const plan = previewRegion(p, area(p, at(0, 1, 4), at(0, 3, 4)), { kind: "remove", through: 1 });
    expect(plan.requiresConfirmation).toBe(true);
    expect(plan.duration).toEqual([1, 2]);
    expect(plan.summary).toMatch(/1\/4.*3\/4.*[Vv]oz/);
    const expected: Fraction = [1, 2];
    expect(voice(plan.project).events.map(e => e.kind === "note" && e.midi)).toEqual([60, 60, 67, 68]);
    expect(voice(plan.project, 0, 1).events.at(-1)).toMatchObject({ kind: "rest", duration: expected });
    expect(voice(plan.project, 0, 2)).toEqual(voice(p, 0, 2));
    expect(voice(plan.project, 0, 1, 1)).toEqual(voice(p, 0, 1, 1));
    expect(p).toEqual(old);
    assertGrid(plan.project);
  });

  it("não aceita seleção de duração nula, nota cortada, pauta ou voz inexistente", () => {
    const p = sample();
    expect(() => previewRegion(p, area(p, at(0), at(0)), { kind: "erase" })).toThrow(/início|fração|duração/i);
    expect(() => previewRegion(p, area(p, at(0), at(0, 1, 8)), { kind: "erase" })).toThrow(/nota/i);
    expect(() => previewRegion(p, { ...area(p), voice: 9 }, { kind: "accent" })).toThrow(/voz/i);
    expect(() => previewRegion(p, { ...area(p), staffCount: 4 }, { kind: "accent" })).toThrow(/pauta/i);
  });
});
