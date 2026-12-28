export type ServiceSample = {
  run: number; revision: number; musicSeconds: number; parts: number; starts: number; status: string;
  queuedMs: number; claimedMs: number; renderStartMs: number; renderEndMs: number;
  readyMs: number; downloadedMs: number; userUs: number; systemUs: number;
  rssStart: number; rssPeak: number; rssEnd: number; memorySamples: number;
  bytes: number; sha256: string; reads: number; writes: number; deletes: number;
};

export const billable = [
  "vcpuSecond", "gibSecond", "apiCall", "read", "write", "delete", "egressGiB", "storageGiBHour",
] as const;
export type Metric = (typeof billable)[number];
type Rates = Record<Metric, number> & { currency: string };

export const capacity = { vcpus: 1, gib: 2, retentionHours: 24, requests: 2 } as const;

export function parseRates(value: unknown): Rates {
  if (!value || Array.isArray(value) || typeof value !== "object") throw new Error("Faltam tarifas.");
  const obj = value as Record<string, unknown>;
  if (typeof obj.currency !== "string" || !/^[A-Z]{3}$/.test(obj.currency)) {
    throw new Error("Informe a moeda de três letras maiúsculas.");
  }
  if (Object.keys(obj).length !== billable.length + 1 || !Object.hasOwn(obj, "currency"))
    throw new Error("Confira as unidades da tabela de tarifas.");
  for (const key of billable) {
    const rate = obj[key];
    if (!Object.hasOwn(obj, key) || typeof rate !== "number" || !Number.isFinite(rate) || rate < 0)
      throw new Error("Tarifa unitária ausente ou inválida em " + key + ".");
  }
  return { ...obj } as Rates;
}

function distribution(values: number[], limit?: number) {
  const sorted = values.slice().sort((a, b) => a - b);
  const rank = (p: number) => sorted[Math.ceil(sorted.length * p) - 1] ?? null;
  return { p50: rank(0.5), p95: rank(0.95), max: rank(1),
    ...(limit === undefined ? {} : { limit, overLimit: sorted.filter(n => n > limit).length }) };
}

function validRow(s: ServiceSample) {
  const times = [s.queuedMs, s.claimedMs, s.renderStartMs, s.renderEndMs, s.readyMs, s.downloadedMs];
  const counts = [s.reads, s.writes, s.deletes, s.userUs, s.systemUs, s.rssStart, s.rssPeak,
    s.rssEnd, s.memorySamples, s.bytes];
  return Number.isInteger(s.run) && s.run > 0 && s.run <= 30 && s.status === "ready" &&
    s.revision === 1 && s.parts === 6 && s.musicSeconds === 180 && s.starts === 1 &&
    times.every((t, i) => Number.isFinite(t) && t >= (times[i-1] ?? 0)) &&
    s.renderEndMs > s.renderStartMs && s.downloadedMs > s.readyMs &&
    counts.every(n => Number.isSafeInteger(n) && n >= 0) && s.userUs + s.systemUs > 0 &&
    s.rssPeak >= Math.max(s.rssStart, s.rssEnd) && Math.min(s.rssStart, s.rssEnd) > 0 &&
    s.memorySamples > 1 && s.reads > 0 && s.writes > 0 && s.bytes > 0 && s.bytes <= 8 * 1024 ** 2 &&
    typeof s.sha256 === "string" && /^[a-f0-9]{64}$/.test(s.sha256);
}

export function summarizeService(samples: ServiceSample[], rates?: unknown) {
  const prices = rates === undefined ? null : parseRates(rates);
  const byOutput = new Map<string, Map<number, ServiceSample>>();
  // Não escolher a primeira saída como gabarito. Uma rodada corrompida
  // na abertura deve invalidar o conjunto sem descartar os demais dados.
  for (const s of samples) {
    if (!validRow(s)) continue;
    const key = s.sha256 + "/" + s.bytes;
    let group = byOutput.get(key);
    if (!group) byOutput.set(key, group = new Map());
    if (!group.has(s.run)) group.set(s.run, s);
  }
  const common = [...byOutput.values()].sort((a,b) => b.size - a.size)[0];
  const rows = common ? [...common.values()] : [];
  if (samples.length !== 30 || rows.length !== 30) {
    return { decision: "incompleta", valid: rows.length, minutes: null, perMinute: null, cost: null } as const;
  }

  const sum = (value: (row: ServiceSample) => number) => rows.reduce((n, row) => n + value(row), 0);
  const queue = (s: ServiceSample) => s.claimedMs - s.queuedMs;
  const active = (s: ServiceSample) => s.readyMs - queue(s);
  const cpu = (s: ServiceSample) => (s.userUs + s.systemUs) / 1e6;
  const serviceMs = distribution(rows.map(active), 90000);
  const minutes = sum(s => s.musicSeconds) / 60;
  const measured = {
    processCpuSeconds: sum(cpu), rssPeakBytes: Math.max(...rows.map(s => s.rssPeak)),
    bytes: sum(s => s.bytes), wallSeconds: sum(s => s.downloadedMs) / 1000,
    reads: sum(s => s.reads), writes: sum(s => s.writes), deletes: sum(s => s.deletes),
  };
  // Hipótese de capacidade alocada da entrada do pedido a uma leitura.
  // Não somar o consumo real de CPU a essa mesma base de cálculo.
  const egressGiB = measured.bytes / 1024 ** 3 / minutes;
  const perMinute = {
    processCpuSeconds: measured.processCpuSeconds / minutes,
    serviceSeconds: sum(active) / 1000 / minutes,
    vcpuSecond: capacity.vcpus * measured.wallSeconds / minutes,
    gibSecond: capacity.gib * measured.wallSeconds / minutes,
    apiCall: capacity.requests * rows.length / minutes,
    read: measured.reads / minutes, write: measured.writes / minutes, delete: measured.deletes / minutes,
    egressGiB, storageGiBHour: egressGiB * capacity.retentionHours,
  };
  let cost = null;
  if (prices) {
    const amounts = billable.map(key => [key, prices[key] * perMinute[key]] as const);
    const unit = amounts.reduce((value, [, charge]) => value + charge, 0);
    if (!Number.isFinite(unit * minutes)) throw new Error("Tarifa acima do limite numérico.");
    cost = { currency: prices.currency, perMinute: unit, total: unit * minutes,
      componentsPerMinute: Object.fromEntries(amounts) };
  }
  return {
    decision: serviceMs.p95 !== null && serviceMs.p95 <= 90000 ? "atingiu" : "repetir",
    valid: rows.length, minutes, measured, perMinute, cost, serviceMs,
    queueMs: distribution(rows.map(queue)),
    renderMs: distribution(rows.map(s => s.renderEndMs - s.renderStartMs)),
    downloadMs: distribution(rows.map(s => s.downloadedMs - s.readyMs)),
    cpuSeconds: distribution(rows.map(cpu)), rssPeakBytes: distribution(rows.map(s => s.rssPeak)),
  } as const;
}

export type ServiceReport = ReturnType<typeof summarizeService>;
