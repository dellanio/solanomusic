import { expect, test } from "vitest";

const raw = () => Array.from({ length: 30 }, (_, i) => ({
  run: i + 1, openMs: 1200, noteMs: 70, saveMs: 100, visible: true, persisted: true,
}));

// Uma coleção de tempos brutos sozinha não estabelece o resultado da prova.
const stats = import.meta.glob<{ summarize: (samples: ReturnType<typeof raw>, width: number) => unknown }>(
  "./performance-stats.ts", { eager: true },
)["./performance-stats.ts"];
const report = (rows: ReturnType<typeof raw>, width: number) => stats?.summarize(rows, width) ?? { rows };

test("SM-58 usa o 29º tempo ordenado no p95 e separa os limites das larguras", () => {
  const rows = raw();
  Object.assign(rows[1]!, { openMs: 6100, noteMs: 112 });
  Object.assign(rows[22]!, { openMs: 5200, noteMs: 105 });
  expect(report(rows, 1440)).toMatchObject({
    decision: "repetir", failed: ["abertura", "nota"],
    openMs: { p50: 1200, p95: 5200, max: 6100, overLimit: 2 }, noteMs: { p95: 105 },
  });
  expect(report(rows, 360)).toMatchObject({ decision: "atingiu", failed: [] });
});

test("o limite de gravação é 250 ms nas duas larguras", () => {
  const rows = raw();
  rows[0]!.saveMs = 251;
  rows[29]!.saveMs = 251;
  for (const width of [360, 1440]) {
    expect(report(rows, width)).toMatchObject({ decision: "repetir", failed: ["persistência"] });
  }
});

test("uma nota fora da tela ou não persistida não pode produzir aprovação", () => {
  const rows = raw();
  rows[7]!.visible = false;
  rows[8]!.persisted = false;
  expect(report(rows, 360)).toMatchObject({ decision: "incompleta", valid: 28 });
  expect(report(raw().slice(1), 1440)).toMatchObject({ decision: "incompleta", valid: 29 });
});

test("não tira a média de tentativas duplicadas, inválidas ou incompletas", () => {
  const rows = raw();
  rows[0]!.run = 2;
  rows[2]!.openMs = Number.NaN;
  rows[3]!.noteMs = -1;
  expect(report(rows, 1440)).toMatchObject({ decision: "incompleta", valid: 27 });
});
