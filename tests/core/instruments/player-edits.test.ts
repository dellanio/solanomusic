import { expect, test } from "vitest";
import { parseProject, type Project } from "../../../src/core/archive";
import { copyExercise, isolateExercise } from "../../../src/core/exercises";
import { previewMeasures } from "../../../src/core/measures";
import type { Measure } from "../../../src/core/model";
import type { Fraction } from "../../../src/core/time";
import { createScore, writeAt } from "../../../src/web/music";

const first = { id: "sopros-1", name: "Sopros 1" };
const second = { id: "sopros-2", name: "Sopros 2" };
const role = (playerId = first.id, from: Fraction = [0,1], to: Fraction = [1,1]) => ({ playerId, from, to });
const spans = (bar: Measure) => (bar as Measure & { players?: ReturnType<typeof role>[] }).players;
const bars = (p: Project) => p.score.parts[0]!.measures;
const assign = (bar: Measure, ...players: ReturnType<typeof role>[]) => Object.assign(bar, { players });
const copy: (target: Project, source: Project, from: number, to: number, title: string,
  map?: ReadonlyMap<string, string>) => void = copyExercise;

function score(keys = ["flute"]) {
  const p = createScore("Estudo de troca", keys, 2);
  Object.assign(p.score, { players: [{...first}, {...second}] });
  assign(bars(p)[0]!, role());
  return p;
}

test("SM-36 · inserir não atribui a nova pausa, duplicar e mover acompanham a identidade de cada compasso", () => {
  const p = score();
  const original = structuredClone(p);
  const inserted = previewMeasures(p, 0, { kind: "insert", side: "before" }).project;
  expect(bars(inserted).map(spans)).toEqual([undefined, [role()], undefined]);
  const doubled = previewMeasures(inserted, 1, { kind: "duplicate" }).project;
  expect(bars(doubled).map(spans)).toEqual([undefined, [role()], [role()], undefined]);
  const [a,b] = bars(doubled).slice(1,3);
  expect(a!.id).not.toBe(b!.id);
  expect(spans(a!)).not.toBe(spans(b!));
  const moved = previewMeasures(doubled, 2, { kind: "move", to: 3 }).project;
  expect(bars(moved)[3]!.id).toBe(b!.id);
  expect(bars(moved).map(spans)).toEqual([undefined, [role()], undefined, [role()]]);
  expect(p).toEqual(original);
});

test("SM-36 · dividir uma nota mantém os dois lados ligados ao mesmo músico, unir recompõe o intervalo", () => {
  const p = score();
  const bar = bars(p)[0]!;
  assign(bar, role(first.id, [1,4], [3,4]));
  writeAt(bar.voices[0]!, [1,4], [1,2], 60);
  const split = previewMeasures(p, 0, { kind: "split", at: [1,2] }).project;
  expect(bars(split).map(spans)).toEqual([
    [role(first.id,[1,4],[1,2])], [role(first.id,[0,1],[1,4])], undefined,
  ]);
  expect(bars(split)[0]!.voices[0]!.events.at(-1)!.marks).toContain("tie");
  const joined = previewMeasures(split, 0, { kind: "join" }).project;
  expect(bars(joined).map(spans)).toEqual(bars(p).map(spans));
  expect(parseProject(joined)).toEqual(joined);
});

test("SM-36 · a união desloca o segundo intervalo pela duração exata do primeiro e preserva lacunas", () => {
  const p = score();
  assign(bars(p)[0]!, role(first.id,[1,8],[3,8]));
  assign(bars(p)[1]!, role(second.id,[1,4],[1,2]));
  const shortened = previewMeasures(p, 0, { kind: "signature", meter: [5,8] }).project;
  const joined = previewMeasures(shortened, 0, { kind: "join" }).project;
  expect(bars(joined).map(spans)).toEqual([[
    role(first.id,[1,8],[3,8]), role(second.id,[7,8],[9,8]),
  ]]);
});

test("SM-36 · encurtar a métrica ou converter em anacruse não pode perder vínculos em pausas", () => {
  const p = score();
  const original = structuredClone(p);
  expect(() => previewMeasures(p, 0, { kind: "signature", meter: [3,4] })).toThrow(/vínculo|intervalo|músico/i);
  expect(() => previewMeasures(p, 0, { kind: "pickup", mode: "convert", length: [1,4] }))
    .toThrow(/vínculo|intervalo|músico/i);
  const expanded = previewMeasures(p, 0, { kind: "signature", meter: [5,4] }).project;
  expect(spans(bars(expanded)[0]!)).toEqual([role()]);
  const pickup = previewMeasures(p, 0, { kind: "pickup", mode: "carry", length: [3,8] }).project;
  expect(bars(pickup).map(spans)).toEqual([
    [role(first.id,[0,1],[3,8])], [role(first.id,[0,1],[5,8])], undefined,
  ]);
  expect(p).toEqual(original);
});

test("SM-36 · a duplicação externa exige associação explícita mesmo com IDs iguais e guarda apenas IDs locais", () => {
  const source = score();
  const target = score();
  const snapshot = structuredClone(target);
  const original = structuredClone(source);
  for (const map of [undefined, new Map<string,string>(), new Map([[first.id,"ausente"]])]) {
    expect(() => copy(target,source,0,0,"Cópia",map)).toThrow(/músico|vínculo|associar/i);
    expect(target).toEqual(snapshot);
  }
  copy(target,source,0,0,"Cópia",new Map([[first.id,second.id]]));
  expect(spans(bars(target)[2]!)).toEqual([role(second.id)]);
  expect(target.layouts.blocks![1]!.origin).toEqual({
    scoreId:source.score.id, revision:source.score.revision, first:1, last:1,
  });
  expect(JSON.stringify(target.layouts)).not.toMatch(/Sopros/);
  expect(spans(bars(isolateExercise(target,1))[0]!)).toEqual([role(second.id)]);
  expect(source).toEqual(original);
  copy(target,target,0,0,"Local");
  expect(spans(bars(target)[3]!)).toEqual([role()]);
});

test("SM-36 · a associação de músicos não pode criar conflito, inclusive com as partes reordenadas", () => {
  const source = score(["flute","clarinet"]);
  const target = score(["flute","clarinet"]);
  const original = structuredClone(target);
  assign(source.score.parts[1]!.measures[0]!, role(second.id));
  for (const part of source.score.parts) writeAt(part.measures[0]!.voices[0]!, [1,4], [1,4], 60);
  expect(() => copy(target,source,0,0,"Conflito",new Map([[first.id,first.id],[second.id,first.id]])))
    .toThrow(/sobreposição|conflito|dois músicos/i);
  expect(target).toEqual(original);
  assign(source.score.parts[1]!.measures[0]!, role());
  source.score.parts.reverse();
  expect(() => parseProject(source)).toThrow(/sobreposição.*compasso 1/i);
});
