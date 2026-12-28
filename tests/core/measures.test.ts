import { describe, expect, it } from "vitest";
import { parseProject, readProject, writeProject } from "../../src/core/archive";
import { measureNumber, previewMeasures as preview } from "../../src/core/measures";
import { staffs, type Measure, type MusicEvent } from "../../src/core/model";
import { collectAttacks } from "../../src/core/ties";
import { fraction, sum } from "../../src/core/time";
import { createScore, writeAt } from "../../src/web/music";

function sample(count = 4) {
  return createScore("Colunas de controle", ["clarinet", "piano"], count);
}
const primary = (p: ReturnType<typeof sample>) => p.score.parts[0]!.measures;
const left = (p: ReturnType<typeof sample>) => p.score.parts[1]!.staves![0]!;
const bar = (p: ReturnType<typeof sample>, i: number) => left(p).measures[i]!;
const last = (m: Measure) => m.voices[3]!;
const whole = (m: Measure, pitch: number) => {
  const event = last(m).events[0]!;
  last(m).events = [{ kind: "note", id: event.id, midi: pitch, start: [0, 1], duration: [1, 1] }];
  return last(m).events[0]!;
};
function triplet(m: Measure) {
  const voice = last(m);
  const events: MusicEvent[] = [0, 1, 2].map(i => ({
    kind: "note", id: "tri-" + i, tuplet: "grupo", midi: 47 + i,
    start: fraction(i, 12), duration: [1, 12],
  }));
  voice.events = [...events, { kind: "rest", id: "cauda", hidden: false, start: [1, 4], duration: [3, 4] }];
}
function grid(p: ReturnType<typeof sample>, count: number) {
  expect(parseProject(p).score.parts).toHaveLength(2);
  expect(staffs(p.score)).toHaveLength(3);
  for (const line of staffs(p.score)) {
    expect(line.measures).toHaveLength(count);
    for (const measure of line.measures) {
      expect(measure.voices).toHaveLength(4);
      for (const voice of measure.voices) {
        expect(sum(voice.events.map(e => e.duration))).toEqual(measure.pickup ?? fraction(...measure.meter));
      }
    }
  }
}

describe("SM-13 estrutura da grade", () => {
  it.each(["before", "after"] as const)("insere duas colunas %s, mantém a grade anterior e as quebras por id", side => {
    const p = sample();
    p.layouts.breaks.push(primary(p)[2]!.id);
    const part = p.score.parts[1]!;
    p.layouts.overrides = [{ partId: part.id, pageBreaks: [part.measures[2]!.id] }];
    const before = structuredClone(p);
    const plan = preview(p, 1, { kind: "insert", side, count: 2 });
    const next = plan.project;
    grid(next, 6);
    expect(plan.index).toBe(side === "before" ? 1 : 2);
    expect(primary(next)[0]).toBe(primary(p)[0]);
    expect(primary(next)[4]!.id).toBe(primary(p)[2]!.id);
    expect(next.layouts).toEqual(p.layouts);
    expect(p).toEqual(before);
    expect(next.score.revision).toBe(p.score.revision);
  });

  it("inserir no começo não cria um exercício nem separa a anacruse", () => {
    const p = sample();
    const first = preview(p, 0, { kind: "insert", side: "before" }).project;
    expect(first.layouts.breaks).toEqual([primary(first)[0]!.id]);
    const picked = preview(p, 0, { kind: "pickup", mode: "insert", length: [1, 16] }).project;
    expect(() => preview(picked, 0, { kind: "insert", side: "before" })).toThrow(/anacruse/i);
  });

  it("duplica um grupo com ids próprios e conserva as âncoras das sílabas", () => {
    const p = sample();
    triplet(bar(p, 1));
    Object.assign(last(bar(p, 1)).events[0]!, { lyrics: ["A-", "É"], chord: "F7", marks: ["slur"] });
    const next = preview(p, 1, { kind: "duplicate" }).project;
    grid(next, 5);
    const original = last(bar(next, 1)).events;
    const copy = last(bar(next, 2)).events;
    expect(copy[0]).toMatchObject({ lyrics: ["A-", "É"], chord: "F7", marks: ["slur"] });
    expect(copy[0]!.id).not.toBe(original[0]!.id);
    expect(copy[0]!.tuplet).not.toBe(original[0]!.tuplet);
    expect(new Set(copy.slice(0, 3).map(e => e.tuplet)).size).toBe(1);
  });

  it("move sem trocar a identidade das barras, referências de página ou destino de ensaio", () => {
    const p = sample();
    primary(p)[1]!.rehearsal = "B";
    p.layouts.breaks.push(primary(p)[1]!.id);
    p.layouts.overrides = [{ systemBreaks: [primary(p)[1]!.id] }];
    const next = preview(p, 1, { kind: "move", to: 3 }).project;
    grid(next, 4);
    for (const [i, staff] of staffs(next.score).entries()) {
      expect(staff.measures.map(m => m.id)).toEqual([0, 2, 3, 1].map(j => staffs(p.score)[i]!.measures[j]!.id));
    }
    expect(primary(next)[3]!.rehearsal).toBe("B");
    expect(next.layouts).toEqual(p.layouts);
  });

  it("prévia de exclusão conta notas do piano e leva quebras órfãs ao sucessor", () => {
    const p = sample();
    whole(bar(p, 1), 43);
    p.layouts.breaks.push(primary(p)[1]!.id);
    const other = p.score.parts[1]!;
    p.layouts.overrides = [{ partId: other.id, systemBreaks: [other.measures[1]!.id], pageBreaks: [other.measures[2]!.id] }];
    const before = structuredClone(p);
    const plan = preview(p, 1, { kind: "delete" });
    expect(plan.requiresConfirmation).toBe(true);
    expect(plan.warnings.join(" ")).toMatch(/1 nota/i);
    expect(plan.project.layouts.breaks).toEqual([primary(p)[0]!.id, primary(p)[2]!.id]);
    expect(plan.project.layouts.overrides?.[0]?.systemBreaks).toEqual([other.measures[2]!.id]);
    grid(plan.project, 3);
    expect(p).toEqual(before);
    expect(() => preview(sample(1), 0, { kind: "delete" })).toThrow(/único|um compasso/i);
  });

  it.each(["slur", "tie"])("não redireciona a %s da mão esquerda para outra nota de mesma altura", mark => {
    const p = sample();
    whole(bar(p, 0), 48).marks = [mark];
    whole(bar(p, 1), 48);
    whole(bar(p, 2), 48);
    expect(() => preview(p, 1, { kind: "delete" })).toThrow(/ligadura/i);
    expect(() => preview(p, 1, { kind: "move", to: 2 })).toThrow(/ligadura/i);
    expect(() => preview(p, 0, { kind: "insert", side: "after" })).toThrow(/ligadura/i);
  });

  it("não transforma a remoção de abertura de ritornelo em retorno implícito ao início", () => {
    const p = sample();
    bar(p, 1).bar = "repeatStart";
    primary(p)[2]!.bar = "repeatEnd";
    expect(() => preview(p, 1, { kind: "delete" })).toThrow(/repetição|ritornelo/i);
    expect(() => preview(p, 2, { kind: "move", to: 0 })).toThrow(/repetição|ritornelo/i);
    const plan = preview(p, 2, { kind: "insert", side: "before" });
    expect(plan.route).toEqual([0, 1, 2, 3, 1, 2, 3, 4]);
  });

  it("impede o corte de uma tercina entre duas de suas notas e aceita o fim do grupo", () => {
    const p = sample();
    triplet(bar(p, 1));
    expect(() => preview(p, 1, { kind: "split", at: [1, 12] })).toThrow(/tercina|quiáltera/i);
    const plan = preview(p, 1, { kind: "split", at: [1, 4] });
    expect(last(bar(plan.project, 1)).events.map(e => e.tuplet)).toEqual(["grupo", "grupo", "grupo"]);
    grid(plan.project, 5);
  });

  it("divide nota longa em continuação ligada, mantém letra e ornamento só no ataque e restitui a duração ao unir", () => {
    const p = sample();
    Object.assign(whole(bar(p, 1), 48), { lyrics: ["Sol"], grace: [47], marks: ["accent"], extra: [52] });
    primary(p)[1]!.bpm = 112;
    primary(p)[1]!.bar = "end";
    const split = preview(p, 1, { kind: "split", at: [1, 2] }).project;
    grid(split, 5);
    expect(primary(split)[1]).toMatchObject({ bpm: 112, meter: [2, 4] });
    expect(primary(split)[1]!.bar).toBeUndefined();
    expect(primary(split)[2]!.bpm).toBeUndefined();
    expect(primary(split)[2]).toMatchObject({ bar: "end", meter: [2, 4] });
    const start = last(bar(split, 1)).events[0]!;
    const end = last(bar(split, 2)).events[0]!;
    expect(start).toMatchObject({ lyrics: ["Sol"], grace: [47], marks: expect.arrayContaining(["accent", "tie"]) });
    for (const field of ["lyrics", "grace", "marks"]) expect(end).not.toHaveProperty(field);
    expect(end).toMatchObject({ start: [0, 1], duration: [1, 2], midi: 48, extra: [52] });
    const joined = preview(split, 1, { kind: "join" }).project;
    grid(joined, 4);
    expect(primary(joined)[1]).toMatchObject({ bpm: 112, meter: [4, 4], bar: "end" });
    expect(collectAttacks(last(bar(joined, 1)).events).map(a => a.duration)).toEqual([[1, 1], [1, 1]]);
  });

  it("une sem perder o nome da voz que aparece só na segunda coluna", () => {
    const p = sample();
    const a = last(bar(p, 1));
    const b = last(bar(p, 2));
    b.name = "Baixo";
    b.lyricLanguages = ["pt-BR"];
    const before = structuredClone(p);
    const joined = preview(p, 1, { kind: "join" }).project;
    grid(joined, 3);
    expect(last(bar(joined, 1))).toMatchObject({ id: a.id, name: "Baixo", lyricLanguages: ["pt-BR"] });
    expect(p).toEqual(before);
  });

  it("interrompe a união se a quarta voz tem nomes distintos e aceita nomes iguais", () => {
    const p = sample();
    last(bar(p, 1)).name = "Solista";
    last(bar(p, 2)).name = "Coro";
    const before = structuredClone(p);
    expect(() => preview(p, 1, { kind: "join" })).toThrow(/nome.*voz|voz.*nome/i);
    expect(p).toEqual(before);
    last(bar(p, 2)).name = "Solista";
    const joined = preview(p, 1, { kind: "join" }).project;
    expect(last(bar(joined, 1)).name).toBe("Solista");
  });

  it("recusa junção que apagaria quebra, mudança de andamento ou marca de ensaio", () => {
    const p = sample();
    p.layouts.breaks.push(primary(p)[2]!.id);
    expect(() => preview(p, 1, { kind: "join" })).toThrow(/quebra|exercício/i);
    p.layouts.breaks.pop();
    bar(p, 2).bpm = 74;
    expect(() => preview(p, 1, { kind: "join" })).toThrow(/andamento/i);
    delete bar(p, 2).bpm;
    primary(p)[2]!.rehearsal = "Retorno";
    expect(() => preview(p, 1, { kind: "join" })).toThrow(/ensaio/i);
  });

  it("fórmula e andamento alcançam a coluna, clave só a pauta escolhida, a armadura fica em som real", () => {
    const p = sample();
    const plan = preview(p, 1, { kind: "signature", meter: [5, 8], groups: [3, 2], key: "Eb", bpm: 72, clef: "tenor" }, left(p).id);
    grid(plan.project, 4);
    for (const s of staffs(plan.project.score)) {
      expect(s.measures[1]).toMatchObject({ meter: [5, 8], groups: [3, 2], key: "Eb", bpm: 72 });
      expect(s.measures[2]!.meter).toEqual([4, 4]);
    }
    expect(bar(plan.project, 1).clef).toBe("tenor");
    expect(primary(plan.project)[1]!.clef).toBeUndefined();
    const split = preview(plan.project, 1, { kind: "split", at: [3, 8] }).project;
    expect(primary(split)[1]).toMatchObject({ meter: [3, 8], groups: [3] });
    expect(primary(split)[2]).toMatchObject({ meter: [2, 8], groups: [2] });
    expect(primary(preview(split, 1, { kind: "join" }).project)[1]).toMatchObject({ groups: [3, 2] });
  });

  it("a menor voz protegida impede encurtamento sem autorização", () => {
    const p = sample();
    last(bar(p, 2)).events[0]!.text = "Respirar";
    expect(() => preview(p, 2, { kind: "signature", meter: [3, 4] })).toThrow(/anot|texto|sinal/i);
    whole(bar(p, 2), 48);
    expect(() => preview(p, 2, { kind: "signature", meter: [3, 4] })).toThrow(/nota|excede/i);
    expect(() => preview(p, 1, { kind: "signature", meter: [5, 8], groups: [2, 2] })).toThrow(/agrup|grupo/i);
    expect(() => preview(p, 1, { kind: "move", to: 9 })).toThrow(/compasso|posição/i);
  });

  it("numeração ancorada sobrevive ao arquivo, à inserção e à exclusão da referência explícita", async () => {
    const p = sample();
    const revised = preview(p, 2, { kind: "renumber", number: 42 }).project;
    const inserted = preview(revised, 0, { kind: "insert", side: "after" }).project;
    const opened = await readProject(await writeProject(inserted));
    if (opened.status !== "ok") throw new Error("Reabertura recusada.");
    for (const line of staffs(opened.project.score)) {
      expect(line.measures.map((_, i) => measureNumber(line.measures, i))).toEqual([1, 2, 3, 42, 43]);
      expect(line.measures[3]!.id).toBe(staffs(p.score).find(s => s.id === line.id)!.measures[2]!.id);
    }
    const reset = preview(opened.project, 3, { kind: "renumber", number: null }).project;
    expect(measureNumber(primary(reset), 4)).toBe(5);
  });
});

describe("SM-15 capacidade e fórmula impressa são independentes", () => {
  it("converte com 1/16, mantém 4/4 e não encurta o último compasso", () => {
    const p = sample();
    writeAt(last(bar(p, 0)), [0, 1], [1, 16], 43);
    const next = preview(p, 1, { kind: "pickup", mode: "convert", length: [1, 16] }).project;
    grid(next, 4);
    expect(bar(next, 0)).toMatchObject({ meter: [4, 4], pickup: [1, 16], id: bar(p, 0).id });
    expect(bar(next, 3)).toEqual(bar(p, 3));
    expect(last(bar(next, 0)).events).toMatchObject([{ midi: 43 }]);
  });

  it("excesso exige destino expresso e pode seguir para uma nova coluna sem reataque", () => {
    const p = sample();
    whole(bar(p, 0), 43);
    expect(() => preview(p, 0, { kind: "pickup", mode: "convert", length: [1, 16] })).toThrow(/excede|excesso|destino/i);
    const plan = preview(p, 0, { kind: "pickup", mode: "carry", length: [1, 16] });
    grid(plan.project, 5);
    const lead = last(bar(plan.project, 0)).events;
    const tail = last(bar(plan.project, 1)).events;
    expect(tail).toMatchObject([{ midi: 43, duration: [15, 16] }, { kind: "rest", duration: [1, 16] }]);
    expect(collectAttacks([...lead, ...tail])).toMatchObject([{ midi: 43, duration: [1, 1] }]);
    expect(bar(plan.project, 4)).toEqual(bar(p, 3));
  });
});
