export type RemoteTrial = {
  scenario: string;
  run: number;
  base: number;
  sentBase: number;
  receipt: number;
  confirmed: number;
  recovered: number;
  editMs: number;
  localMs: number;
  sendMs: number;
  receiveMs: number;
  confirmMs: number;
  readMs: number;
  posts: number;
  requestBytes: number;
  status: number;
  networkApplied: boolean;
  sameContent: boolean;
  draftAck: boolean;
};

function distribution(values: number[], limit?: number) {
  values.sort((a, b) => a - b);
  const percentile = (p: number) => values[Math.ceil(values.length * p) - 1] ?? null;
  return {
    p50: percentile(0.50), p95: percentile(0.95), max: percentile(1),
    ...(limit === undefined ? {} : { limit, overLimit: values.filter(n => n > limit).length }),
  };
}

export function summarizeRemote(samples: RemoteTrial[], scenario: string) {
  const seen = new Set<number>();
  const rows = samples.filter(r => {
    if (!Number.isInteger(r.run) || r.run < 1 || r.run > 30 || seen.has(r.run)) return false;
    seen.add(r.run);
    const clock = [r.editMs, r.localMs, r.sendMs, r.receiveMs, r.confirmMs];
    return r.scenario === scenario && r.base === 1 && r.sentBase === r.base &&
      r.receipt === r.base + 1 && r.confirmed === r.receipt && r.recovered === r.receipt &&
      r.posts === 1 && r.status === 200 && Number.isSafeInteger(r.requestBytes) && r.requestBytes > 0 &&
      r.networkApplied && r.sameContent && r.draftAck && Number.isFinite(r.readMs) && r.readMs > 0 &&
      clock.every((t, i) => Number.isFinite(t) && t >= (clock[i - 1] ?? 0));
  });
  const localMs = distribution(rows.map(r => r.localMs), 250);
  const confirmMs = distribution(rows.map(r => r.confirmMs), 5000);
  const failed: string[] = [];
  if (localMs.p95 !== null && localMs.p95 > 250) failed.push("persistência");
  if (confirmMs.p95 !== null && confirmMs.p95 > 5000) failed.push("confirmação");
  const decision = samples.length !== 30 || rows.length !== 30 ? "incompleta" : failed.length ? "repetir" : "atingiu";
  return {
    decision, failed, valid: rows.length, localMs, confirmMs,
    editMs: distribution(rows.map(r => r.editMs)),
    waitMs: distribution(rows.map(r => r.sendMs - r.localMs)),
    apiMs: distribution(rows.map(r => r.receiveMs - r.sendMs)),
    ackMs: distribution(rows.map(r => r.confirmMs - r.receiveMs)),
    readMs: distribution(rows.map(r => r.readMs)),
    requestBytes: distribution(rows.map(r => r.requestBytes)),
  };
}
