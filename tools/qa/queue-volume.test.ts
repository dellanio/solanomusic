import { beforeAll, expect, test } from "vitest";
import { queueVolume, volumeSummary } from "./queue-volume";

// Testar a soma e a minimização com um único controle pequeno.
// A coleta das três escalas fica no comando explícito de terminal.
let raw = "";
beforeAll(async () => {
  raw = volumeSummary(await queueVolume(["small"]));
});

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
