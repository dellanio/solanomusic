import { strFromU8, unzipSync } from "fflate";
import { expect, test } from "vitest";

const mib = 1024 ** 2;
const rows = () => Array.from({ length: 30 }, (_, i) => ({
  run: i + 1, revision: 1, musicSeconds: 180, parts: 6, starts: 1, status: "ready",
  queuedMs: 250, claimedMs: 7250, renderStartMs: 7500, renderEndMs: 12500, readyMs: 13000, downloadedMs: 15000,
  userUs: 4_000_000, systemUs: 1_000_000, rssStart: 90 * mib, rssPeak: 128 * mib, rssEnd: 100 * mib,
  memorySamples: 50, bytes: 3 * mib, sha256: "a".repeat(64), reads: 12, writes: 6, deletes: 0,
}));
type Trial = ReturnType<typeof rows>[number];
type Totals = { cost: { currency: string; perMinute: number; total: number } | null;
  perMinute: Record<string, number> | null };
type Analyzer = { summarizeService(samples: Trial[], rates?: unknown): Totals };
const api = import.meta.glob<Analyzer>("./audio-cost.ts", { eager: true })["./audio-cost.ts"];
const summarize = (samples: Trial[], rates?: unknown) => api?.summarizeService(samples, rates);

// XTS identifica testes. Os coeficientes 0 e 1 isolam uma única unidade
// de cada vez e nunca são usados no relatório da coleta ou na planilha.
const zero = {
  currency: "XTS", vcpuSecond: 0, gibSecond: 0, apiCall: 0, read: 0, write: 0,
  delete: 0, egressGiB: 0, storageGiBHour: 0,
};

test("SM-59 separa a fila da entrega e calcula o p95 no 29º de 30 valores", () => {
  const sample = rows();
  for (const [at, extra] of [[5, 84000], [12, 85000]] as const) {
    sample[at]!.renderEndMs += extra;
    sample[at]!.readyMs += extra;
    sample[at]!.downloadedMs += extra;
  }
  expect(summarize(sample)).toMatchObject({
    decision: "atingiu", valid: 30, minutes: 90, queueMs: { p95: 7000 }, renderMs: { p50: 5000 },
    serviceMs: { p50: 6000, p95: 90000, max: 91000, overLimit: 1 }, downloadMs: { p50: 2000 },
  });
  sample[5]!.readyMs++;
  expect(summarize(sample)).toMatchObject({ decision: "repetir", serviceMs: { p95: 90001, overLimit: 2 } });
});

test("o consumo por minuto usa tempo de CPU e memória reais e distingue capacidade reservada", () => {
  const report = summarize(rows());
  expect(report).toMatchObject({
    measured: { processCpuSeconds: 150, rssPeakBytes: 128 * mib, bytes: 90 * mib },
    perMinute: { serviceSeconds: 2, vcpuSecond: 5, gibSecond: 10, read: 4, write: 2, delete: 0,
      egressGiB: 1/1024, storageGiBHour: 24/1024 },
    cost: null,
  });
  expect(report?.perMinute?.processCpuSeconds).toBeCloseTo(5 / 3, 9);
  expect(report?.perMinute?.apiCall).toBeCloseTo(2 / 3, 9);
});

test("sem todas as saídas íntegras não há medição nem estimativa de preço", () => {
  for (const change of [
    { run: 2 }, { revision: 2 }, { musicSeconds: 179 }, { parts: 5 }, { starts: 0 }, { status: "failed" },
    { sha256: "b".repeat(64) }, { bytes: 0 }, { claimedMs: 100 }, { renderEndMs: 14000 },
    { userUs: Number.NaN }, { systemUs: -1 }, { rssPeak: 1 }, { memorySamples: 1 }, { writes: -1 },
  ]) {
    const sample = rows();
    Object.assign(sample[14]!, change);
    expect(summarize(sample, zero), JSON.stringify(change)).toMatchObject({
      decision: "incompleta", valid: 29, cost: null, perMinute: null,
    });
  }
  expect(summarize(rows().slice(1))).toMatchObject({ decision: "incompleta", valid: 29 });
  expect(summarize([...rows(), rows()[1]!])).toMatchObject({ decision: "incompleta", cost: null });
});

test("tarifas externas explícitas calculam as parcelas sem cobrar CPU observada duas vezes", () => {
  const sample = rows();
  for (const [key, expected] of Object.entries({
    vcpuSecond: 5, gibSecond: 10, apiCall: 2/3, read: 4, write: 2, delete: 0,
    egressGiB: 1/1024, storageGiBHour: 24/1024,
  })) {
    const report = summarize(sample, { ...zero, [key]: 1 });
    expect(report?.cost?.currency).toBe("XTS");
    expect(report?.cost?.perMinute).toBeCloseTo(expected, 9);
    expect(report?.cost?.total).toBeCloseTo(expected * 90, 9);
  }
  expect(summarize(sample, { ...zero, vcpuSecond: 1, gibSecond: 1 })?.cost?.perMinute).toBe(15);
});

test("recusa moeda ausente e coeficientes incompletos, inválidos ou em unidades desconhecidas", () => {
  for (const rates of [
    null, {}, { ...zero, currency: "" }, { ...zero, gibSecond: undefined }, { ...zero, read: "1" },
    { ...zero, read: -1 }, { ...zero, write: Infinity }, { ...zero, extra: 1 },
  ]) expect(() => summarize(rows(), rates)).toThrow(/tarifa|moeda/i);
  expect(summarize(rows(), zero)).toMatchObject({ cost: { perMinute: 0, total: 0 } });
});

test("a planilha de serviço abre com tarifa e moeda em branco e conserva as 30 medições", () => {
  const sample = rows();
  const report = summarize(sample);
  type Book = { workbook(data: Trial[], report: Totals): Uint8Array };
  const output = import.meta.glob<Book>("./audio-cost-book.ts", { eager: true })["./audio-cost-book.ts"];
  const file = report && output?.workbook(sample, report);
  expect(file).toBeInstanceOf(Uint8Array);
  const parts = unzipSync(file!);
  const xml = (path: string) => strFromU8(parts[path]!);
  expect(xml("xl/workbook.xml")).toContain("Medições");
  const overview = xml("xl/worksheets/sheet1.xml");
  expect(overview).toContain("COUNT(C7:C14)=8");
  expect(overview).toContain("MIN(C7:C14)&gt;=0");
  expect(overview).toContain('r="B2"');
  for (const cell of ["B2", ...Array.from({ length: 8 }, (_, i) => "C" + (7 + i))]) {
    expect(overview).toMatch(new RegExp('<c r="' + cell + '"[^>]*\\/>'));
  }
  expect(xml("xl/worksheets/sheet2.xml").match(/<row\b/g)).toHaveLength(31);
  expect(Object.keys(parts).every(path => !path.includes("externalLinks"))).toBe(true);
});
