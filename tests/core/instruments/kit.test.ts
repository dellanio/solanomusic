import { expect, test } from "vitest";
import { readProject, writeProject } from "../../../src/core/archive";
import ensemble from "../../fixtures/ensemble.json";
import { hitById, previewHit, resolveHit, setHit } from "../../../src/core/instruments/kit";
import { catalog, instrumentSchema } from "../../../src/core/instruments/profile";

const closed = { id: "fechado", name: "Chimbal fechado", line: 1, head: "X" as const, midi: 42 };
const open = { id: "aberto", name: "Chimbal aberto", line: 1, head: "CX" as const, midi: 46 };
const kit = { id: "kit", name: "Kit da turma", writtenOffset: 0, percussion: true, lines: 1, kit: [closed, open] };

test("SM-38 duas cabeças na mesma linha distinguem os sons do chimbal", () => {
  expect(resolveHit(kit, 1, "X")).toEqual(closed);
  expect(resolveHit(kit, 1, "CX")).toEqual(open);
  expect(() => resolveHit(kit, 1, "DI")).toThrow();
  expect(() => hitById(kit, "ausente")).toThrow();
});

test("M09 pré-escuta dispara uma vez por técnica e não escreve na obra", () => {
  const sounds: number[] = [];
  const before = structuredClone(kit);
  for (const id of ["aberto", "fechado"]) {
    previewHit(kit, id, (midi: number) => sounds.push(midi));
  }
  expect(sounds).toEqual([46, 42]);
  expect(kit).toEqual(before);
});

test("uma técnica reabre com a cabeça, o som e o mapa pessoais", async () => {
  const project = structuredClone(ensemble);
  project.instruments[5] = kit;
  const event = project.score.parts[5]!.measures[0]!.voices[0]!.events[0]!;
  setHit(kit, event, "aberto");
  expect(event).toMatchObject({ id: "n5", midi: 46, head: "CX", hit: "aberto" });
  expect(await readProject(await writeProject(project))).toEqual({ status: "ok", project });
});

test("recusa linha fora da pauta, MIDI inválido, IDs ou posições ambíguas e dados extras", () => {
  for (const change of [
    { line: 2 }, { line: 0 }, { midi: 128 }, { midi: -1 }, { id: "fechado" }, { head: "X" },
    { head: "ilegal" }, { url: "privado" },
  ]) {
    const value = { ...kit, kit: [closed, { ...open, ...change }] };
    expect(instrumentSchema.safeParse(value).success).toBe(false);
  }
});

test("todo kit P0 é tocável pelos controles definidos na sua legenda", () => {
  const instruments = catalog.filter(item => item.percussion);
  expect(instruments).toHaveLength(18);
  for (const item of instruments) {
    expect(item.kit!.length).toBeGreaterThan(0);
    for (const hit of item.kit!) {
      expect(resolveHit(item, hit.line, hit.head)).toEqual(hit);
      expect(hitById(item, hit.id)).toEqual(hit);
    }
  }
});
