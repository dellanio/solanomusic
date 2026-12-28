import { expect, test } from "vitest";

const raw = () => Array.from({ length: 30 }, (_, i) => ({
  run: i + 1, scenario: "auto-cold", base: 1, sentBase: 1, receipt: 2, confirmed: 2, recovered: 2,
  editMs: 20, localMs: 160, sendMs: 1050, receiveMs: 1450, confirmMs: 1900, readMs: 900,
  posts: 1, status: 200, requestBytes: 56000, networkApplied: true, sameContent: true, draftAck: true,
}));

// Tempos brutos não distinguem uma confirmação de uma edição ainda pendente.
const measurement = import.meta.glob<{ summarizeRemote: (samples: ReturnType<typeof raw>, scenario: string) => unknown }>(
  "./remote-stats.ts", { eager: true },
)["./remote-stats.ts"];
const summary = (rows: ReturnType<typeof raw>) => measurement?.summarizeRemote(rows, "auto-cold") ?? { rows };

test("SM-58 cronometra da edição à confirmação, separando envio, recibo e leitura posterior", () => {
  const rows = raw();
  rows[3]!.confirmMs = 5300;
  rows[20]!.confirmMs = 5000;
  expect(summary(rows)).toMatchObject({
    valid: 30, decision: "atingiu", failed: [],
    confirmMs: { p50: 1900, p95: 5000, max: 5300, overLimit: 1 },
    waitMs: { p50: 890 }, apiMs: { p50: 400 }, ackMs: { p50: 450 }, readMs: { p50: 900 },
  });
  rows[20]!.confirmMs = 5001;
  expect(summary(rows)).toMatchObject({ decision: "repetir", failed: ["confirmação"] });
});

test("separa o custo local de um recibo remoto dentro da meta", () => {
  const rows = raw();
  rows[0]!.localMs = 330;
  rows[1]!.localMs = 251;
  expect(summary(rows)).toMatchObject({
    decision: "repetir", failed: ["persistência"], localMs: { limit: 250, p95: 251 },
  });
});

test("não aprova outra base, revisão, corpo, regra de rede ou rascunho ainda pendente", () => {
  for (const change of [
    { sentBase: 0 }, { receipt: 3 }, { confirmed: 1 }, { recovered: 3 }, { sameContent: false },
    { networkApplied: false }, { posts: 2 }, { status: 500 }, { requestBytes: 0 }, { draftAck: false },
  ]) {
    const rows = raw();
    Object.assign(rows[11]!, change);
    expect(summary(rows)).toMatchObject({ decision: "incompleta", valid: 29 });
  }
});

test("caches, rodadas duplicadas e relógios incompatíveis não completam as 30 confirmações", () => {
  const rows = raw();
  rows[5]!.scenario = "auto-warm";
  rows[7]!.run = 2;
  rows[10]!.localMs = Number.NaN;
  rows[13]!.confirmMs = 500;
  rows[16]!.receiveMs = 800;
  expect(summary(rows)).toMatchObject({ decision: "incompleta", valid: 25 });
  expect(summary(raw().slice(1))).toMatchObject({ decision: "incompleta", valid: 29 });
});
