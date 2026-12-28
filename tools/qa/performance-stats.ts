export type Trial = {
  run: number;
  openMs: number;
  noteMs: number;
  saveMs: number;
  visible: boolean;
  persisted: boolean;
};

function metrics(times: number[], limit: number) {
  times.sort((a, b) => a - b);
  const rank = (p: number) => times[Math.ceil(p * times.length) - 1] ?? null;
  return {
    limit, p50: rank(0.50), p95: rank(0.95), max: rank(1),
    overLimit: times.filter(ms => ms > limit).length,
  };
}

export function summarize(samples: Trial[], width: number) {
  const seen = new Set<number>();
  const valid = samples.filter(sample => {
    if (!Number.isInteger(sample.run) || sample.run < 1 || sample.run > 30 || seen.has(sample.run)) return false;
    seen.add(sample.run);
    return sample.visible && sample.persisted &&
      [sample.openMs, sample.noteMs, sample.saveMs].every(ms => Number.isFinite(ms) && ms >= 0);
  });
  const openMs = metrics(valid.map(s => s.openMs), width === 360 ? 7000 : 4000);
  const noteMs = metrics(valid.map(s => s.noteMs), width === 360 ? 150 : 100);
  const saveMs = metrics(valid.map(s => s.saveMs), 250);
  const failed: string[] = [];
  if (openMs.p95 !== null && openMs.p95 > openMs.limit) failed.push("abertura");
  if (noteMs.p95 !== null && noteMs.p95 > noteMs.limit) failed.push("nota");
  if (saveMs.p95 !== null && saveMs.p95 > saveMs.limit) failed.push("persistência");
  const decision = valid.length !== 30 || samples.length !== 30 ? "incompleta" : failed.length ? "repetir" : "atingiu";
  return { decision, valid: valid.length, failed, openMs, noteMs, saveMs };
}
