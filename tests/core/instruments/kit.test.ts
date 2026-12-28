import { expect, test } from "vitest";
import { readProject, writeProject } from "../../../src/core/archive";
import ensemble from "../../fixtures/ensemble.json";

const modules = import.meta.glob<Record<string, any>>("../../../src/core/instruments/*.ts", { eager: true });
const api = modules["../../../src/core/instruments/kit.ts"];
const profiles = modules["../../../src/core/instruments/profile.ts"];

const closed = { id: "fechado", name: "Chimbal fechado", line: 1, head: "X" as const, midi: 42 };
const open = { id: "aberto", name: "Chimbal aberto", line: 1, head: "CX" as const, midi: 46 };
const kit = { id: "kit", name: "Kit da turma", writtenOffset: 0, percussion: true, lines: 1, kit: [closed, open] };

test("SM-38 duas cabeças na mesma linha distinguem os sons do chimbal", () => {
  expect(api?.resolveHit(kit, 1, "X")).toEqual(closed);
  expect(api?.resolveHit(kit, 1, "CX")).toEqual(open);
  expect(() => api?.resolveHit(kit, 1, "DI")).toThrow();
  expect(() => api?.hitById(kit, "ausente")).toThrow();
});

test("M09 pré-escuta dispara uma vez por técnica e não escreve na obra", () => {
  const sounds: number[] = [];
  const before = structuredClone(kit);
  for (const id of ["aberto", "fechado"]) {
    api?.previewHit(kit, id, (midi: number) => sounds.push(midi));
  }
  expect(sounds).toEqual([46, 42]);
  expect(kit).toEqual(before);
});

test("uma técnica reabre com a cabeça, o som e o mapa pessoais", async () => {
  const project = structuredClone(ensemble);
  project.instruments[5] = kit;
  const event = project.score.parts[5]!.measures[0]!.voices[0]!.events[0]!;
  api?.setHit(kit, event, "aberto");
  expect(event).toMatchObject({ id: "n5", midi: 46, head: "CX", hit: "aberto" });
  expect(await readProject(await writeProject(project))).toEqual({ status: "ok", project });
});

test("recusa linha fora da pauta, MIDI inválido, IDs ou posições ambíguas e dados extras", () => {
  for (const change of [
    { line: 2 }, { line: 0 }, { midi: 128 }, { midi: -1 }, { id: "fechado" }, { head: "X" },
    { head: "ilegal" }, { url: "privado" },
  ]) {
    const value = { ...kit, kit: [closed, { ...open, ...change }] };
    expect(profiles?.instrumentSchema.safeParse(value).success).toBe(false);
  }
});

test("todo kit P0 é tocável pelos controles definidos na sua legenda", () => {
  const instruments = profiles?.catalog.filter((item: { percussion?: boolean }) => item.percussion) ?? [];
  expect(instruments).toHaveLength(18);
  for (const item of instruments) {
    expect(item.kit.length).toBeGreaterThan(0);
    for (const hit of item.kit) {
      expect(api?.resolveHit(item, hit.line, hit.head)).toEqual(hit);
      expect(api?.hitById(item, hit.id)).toEqual(hit);
    }
  }
});
