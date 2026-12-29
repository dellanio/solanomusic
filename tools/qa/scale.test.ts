import { expect, test } from "vitest";
import { readProject, writeProject } from "../../src/core/archive";
import { inspect, sizes, specimen } from "./scale-project";

for (const size of ["small", "large"] as const) {
  test("SM-58 preserva toda a obra " + size + " na ida e volta pelo .solano", async () => {
    const project = specimen(size);
    const original = await inspect(project);
    expect(original.size).toEqual(sizes[size]);
    const bytes = await writeProject(project);
    const result = await readProject(bytes);
    if (result.status !== "ok") throw new Error(result.message);
    expect(await inspect(result.project)).toEqual(original);
  }, 30000);
}

test("a comparação da prova percebe uma única altura alterada sem mudança de contagem", async () => {
  const project = specimen("small");
  const original = await inspect(project);
  const note = project.score.parts.at(-1)!.measures.at(-1)!.voices.at(-1)!.events.at(-1)!;
  if (note.kind !== "note") throw new Error("Pulso de controle ausente.");
  note.midi++;
  const altered = await inspect(project);
  expect(altered.size).toEqual(original.size);
  expect(altered.sha256).not.toBe(original.sha256);
});
