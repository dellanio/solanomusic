import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { beforeAll, expect, test } from "vitest";

// O modo curto percorre o mesmo caminho do ensaio das três escalas.
// Nenhum número de volume depende de dados de uma conta externa.
let raw = "";
beforeAll(() => {
  const proof = "tools/qa/queue-volume.ts";
  if (!existsSync(proof)) return;
  const run = spawnSync(process.execPath, ["--import", "tsx", proof, "--quick"], {
    encoding: "utf8", timeout: 12000,
  });
  if (run.status !== 0) throw new Error(run.stderr || String(run.error));
  raw = run.stdout.trim();
}, 15000);

test("SM-59 · bytes por obra somam os dois arquivos de revisão e separam a cópia temporária", () => {
  expect(raw).toMatch(/^SM59_VOLUME \{/);
  const { profiles } = JSON.parse(raw.slice("SM59_VOLUME ".length));
  expect(profiles).toHaveLength(1);
  const p = profiles[0];
  expect(p).toMatchObject({
    size: "small", staves: 2, measures: 32, events: 400,
    revisions: [{ revision: 1, blocks: 1 }, { revision: 2, blocks: 1 }],
    delivery: { revision: 1, blocks: 1 },
    reopened: [1, 2], temporaryAfterExpiry: 0,
  });
  const [first, second] = p.revisions;
  expect(p.scoreFileBytes).toBe(first.fileBytes + second.fileBytes);
  expect(p.scoreMetadataBytes).toBe(p.headBytes + first.metadataBytes + second.metadataBytes);
  expect(p.delivery.fileBytes).toBe(first.fileBytes);
  expect(p.delivery.stateBytes).toBeGreaterThan(0);
  expect(p.revisionReads.metadata).toBeGreaterThan(0);
  expect(p.revisionReads.blocks).toBe(1);
  expect(p.deliveryReads.metadata).toBeGreaterThan(0);
  expect(p.deliveryReads.blocks).toBe(1);
});

test("SM-59 · a saída do instrumento omite identificadores, conteúdo e dados de acesso", () => {
  expect(raw).toContain("SM59_VOLUME ");
  expect(raw).not.toMatch(/qa-small|solanoUsers|Partitura|Prova pequena|controle|scoreId|jobId|operationId|midi|auth|token|https?:|\b[0-9a-f]{8}-[0-9a-f]{4}-/i);
});
