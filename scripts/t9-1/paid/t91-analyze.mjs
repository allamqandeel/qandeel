// RECOVERY-01 Task 9.1 v1.3 — the evidence summary of the paid validation (free: reads the ledger and the stage outputs only).
//   node scripts/t9-1/paid/t91-analyze.mjs <out root> [mode=paid]
// Writes <root>/<mode>-analysis.json and prints it. No text of any conversation is printed.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2];
const mode = process.argv[3] ?? 'paid';
const ledger = JSON.parse(readFileSync(join(root, `${mode}-ledger.json`), 'utf8'));
const lines = (p) => (existsSync(p) ? readFileSync(p, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const json = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null);

const pct = (values, p) => {
  const s = values.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b);
  if (s.length === 0) return null;
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))];
};
/** p50 / p90 / p95 / max, each only when the sample supports it (p90 from 10, p95 from 20). */
const dist = (values) => {
  const v = values.filter((x) => typeof x === 'number' && Number.isFinite(x));
  if (v.length === 0) return { n: 0 };
  return { n: v.length, p50: pct(v, 50), ...(v.length >= 10 ? { p90: pct(v, 90) } : {}), ...(v.length >= 20 ? { p95: pct(v, 95) } : {}), max: Math.max(...v), min: Math.min(...v) };
};
const count = (list, f) => list.filter(f).length;
const round = (x, d = 6) => (x === null || x === undefined ? x : Number(x.toFixed(d)));

function classify(a) {
  if (a.httpStatus !== null && a.httpStatus >= 400) return `http-${a.httpStatus}`;
  if (a.terminal === 'response.completed') return 'completed';
  if (a.terminal === 'response.incomplete') return `incomplete:${a.incompleteReason ?? '-'}`;
  if (a.terminal === 'response.failed') return 'failed';
  if (a.headersMs === null || a.httpStatus === null) return 'aborted-before-headers';
  if (a.firstDataMs === null) return 'aborted-after-headers-before-delta';
  return 'aborted-after-first-delta';
}

function lunaSection(attempts) {
  const settled = attempts.filter((a) => a.settled);
  const classes = {};
  for (const a of settled) classes[classify(a)] = (classes[classify(a)] ?? 0) + 1;
  const gaps = []; const maxGap = [];
  for (const a of settled) {
    const d = a.deltaMs ?? [];
    let m = 0;
    for (let i = 1; i < d.length; i += 1) { gaps.push(d[i] - d[i - 1]); m = Math.max(m, d[i] - d[i - 1]); }
    if (d.length > 1) maxGap.push(m);
  }
  const done = settled.filter((a) => a.terminal);
  const u = done.filter((a) => a.usage);
  return {
    attempts: attempts.length, settled: settled.length, classes,
    headersMs: dist(settled.map((a) => a.headersMs).filter((x, i) => settled[i].httpStatus !== null)),
    firstDeltaMs: dist(settled.map((a) => a.firstDataMs)),
    completeMs: dist(done.map((a) => a.totalMs)),
    interDeltaMs: dist(gaps), maxInterDeltaPerAttemptMs: dist(maxGap), deltasPerAttempt: dist(done.map((a) => (a.deltaMs ?? []).length)),
    firstDeltaOver: { '1000': count(settled, (a) => a.firstDataMs > 1000), '1500': count(settled, (a) => a.firstDataMs > 1500), '2000': count(settled, (a) => a.firstDataMs > 2000) },
    completeOver: { '3000': count(done, (a) => a.totalMs > 3000), '4000': count(done, (a) => a.totalMs > 4000), '5000': count(done, (a) => a.totalMs > 5000) },
    usage: {
      input: dist(u.map((a) => a.usage.input)), cached: dist(u.map((a) => a.usage.cached)), cacheWrite: dist(u.map((a) => a.usage.cacheWrite)),
      output: dist(u.map((a) => a.usage.output)), atOrAbove160: count(u, (a) => a.usage.output >= 160), cachedShare: round(u.reduce((s, a) => s + (a.usage.cached ?? 0), 0) / Math.max(1, u.reduce((s, a) => s + a.usage.input, 0)), 4),
    },
    usd: { reserved: round(attempts.reduce((s, a) => s + a.reservationUsd, 0)), settled: round(settled.reduce((s, a) => s + (a.actualUsd ?? 0), 0)),
      settledAtReservation: count(settled, (a) => a.usageSource !== 'reported'), reportedMean: round(u.reduce((s, a) => s + a.actualUsd, 0) / Math.max(1, u.length), 7) },
  };
}

function ttsSection(attempts) {
  const settled = attempts.filter((a) => a.settled);
  const byStatus = {};
  for (const a of settled) { const k = a.httpStatus === null ? `transport:${a.transportError ?? 'none'}` : String(a.httpStatus); byStatus[k] = (byStatus[k] ?? 0) + 1; }
  const ok = settled.filter((a) => a.httpStatus === 200);
  return {
    attempts: attempts.length, byStatus, retryAfterSeen: settled.filter((a) => a.retryAfter).map((a) => ({ n: a.n, status: a.httpStatus, retryAfter: a.retryAfter })),
    providerErrors: settled.filter((a) => a.providerError).map((a) => ({ n: a.n, status: a.httpStatus, error: a.providerError })),
    headersMs: dist(ok.map((a) => a.headersMs)), firstAudioByteMs: dist(ok.map((a) => a.firstDataMs)), completeMs: dist(ok.map((a) => a.totalMs)),
    chars: dist(settled.map((a) => a.chars)), audioSeconds: dist(ok.map((a) => (a.usage?.audio ?? 0) / 25)),
    noAudio: count(ok, (a) => !a.audioBytes), finishReasons: Object.fromEntries([...new Set(ok.map((a) => a.finishReason ?? '-'))].map((r) => [r, count(ok, (a) => (a.finishReason ?? '-') === r)])),
    usd: { reserved: round(attempts.reduce((s, a) => s + a.reservationUsd, 0)), settled: round(settled.reduce((s, a) => s + (a.actualUsd ?? 0), 0)), settledAtReservation: count(settled, (a) => a.usageSource !== 'reported'),
      overReservation: count(settled, (a) => a.overReservation) },
  };
}

function turnsSection(rows, ops) {
  const replies = rows.filter((r) => r.tag !== 'S');
  const failOps = ops.filter((o) => o.domain === 'MODEL_PROVIDER_ATTEMPT');
  const failClasses = {};
  for (const o of failOps) failClasses[o.outcome] = (failClasses[o.outcome] ?? 0) + 1;
  return {
    turns: rows.length,
    outcomes: Object.fromEntries([...new Set(rows.map((r) => r.outcome))].map((k) => [k, count(rows, (r) => r.outcome === k)])),
    failures: Object.fromEntries([...new Set(rows.filter((r) => r.failure).map((r) => r.failure))].map((k) => [k, count(rows, (r) => r.failure === k)])),
    deliveryStates: Object.fromEntries([...new Set(rows.map((r) => r.deliveryState))].map((k) => [k, count(rows, (r) => r.deliveryState === k)])),
    recoveryLines: rows.filter((r) => r.failureLine).map((r) => `${r.conv}#${r.k}:${r.failureLine}`),
    turnsWithRetry: count(rows, (r) => r.attempts.filter((n) => n).length > 1),
    providerAttemptFailures: failClasses,
    speechEndToCommitMs: dist(rows.map((r) => r.speechEndToCommitMs)),
    commitToFirstReleaseMs: dist(replies.map((r) => r.commitToFirstReleaseMs)),
    commitToFirstAudioMs: dist(replies.map((r) => r.commitToFirstAudioMs)),
    speechEndToFirstAudioMs: dist(replies.map((r) => r.speechEndToFirstAudioMs)),
    contextReadyMs: dist(rows.map((r) => r.stages?.context_ready)), contextReadMs: dist(rows.map((r) => r.stages?.context_read)),
    retrieval: Object.fromEntries([...new Set(rows.map((r) => r.context?.retrieval ?? '-'))].map((k) => [k, count(rows, (r) => (r.context?.retrieval ?? '-') === k)])),
    bargeIns: { applied: count(rows, (r) => r.bargeIn === 'APPLIED'), ignored: count(rows, (r) => r.bargeIn === 'IGNORED'), packetsAfterApplied: dist(rows.filter((r) => r.bargeIn === 'APPLIED').map((r) => r.packetsAfterBargeIn)) },
    underrunMs: dist(replies.filter((r) => r.commitToFirstAudioMs !== null).map((r) => r.underrunMs)),
    intentsByTag: Object.fromEntries(['C', 'O', 'X', 'P', 'F', 'L', 'I', 'B'].map((t) => [t, { turns: count(rows, (r) => r.tag === t), action: count(rows, (r) => r.tag === t && r.intent), preference: count(rows, (r) => r.tag === t && r.preferenceChanges > 0) }])),
    heardNotPrefix: count(rows, (r) => r.heardIsPrefixOfReleased === false && r.heardChars > 0), markupInHeard: count(rows, (r) => r.markupInHeard),
    releasedChars: dist(replies.map((r) => r.releasedChars)),
  };
}

const attempts = ledger.attempts;
const byStage = (stage, provider) => attempts.filter((a) => a.tag?.stage === stage && a.provider === provider);
const stageDir = (stage) => join(root, `${mode}-${stage}`);
const out = {
  ledger: { settledUsd: ledger.settledUsd, totalUsd: round(ledger.settledUsd.A + ledger.settledUsd.B), halted: ledger.halted, attempts: attempts.length, auth: ledger.auth,
    runs: ledger.runs.map((r) => ({ label: r.label, phase: r.phase, attempts: r.attempts, blocked: r.blocked.length })),
    remaining: { A: round(0.75 - ledger.settledUsd.A), B: round(1.25 - ledger.settledUsd.B), total: round(2 - ledger.settledUsd.A - ledger.settledUsd.B) },
    lunaA: count(attempts, (a) => a.phase === 'A' && a.provider === 'luna'), lunaB: count(attempts, (a) => a.phase === 'B' && a.provider === 'luna'), ttsB: count(attempts, (a) => a.phase === 'B' && a.provider === 'tts') },
};
const luna = byStage('luna', 'luna');
if (luna.length) {
  const ops = json(join(stageDir('luna'), 'luna-ops.json'))?.ops ?? [];
  out.phaseA = { luna: lunaSection(luna), first100Stalls: count(attempts.filter((a) => a.phase === 'A' && a.provider === 'luna').slice(0, 100), (a) => a.settled && a.firstDataMs === null && !a.terminal),
    turns: turnsSection(lines(join(stageDir('luna'), 'luna-turns.jsonl')), ops),
    refusals: count(json(join(stageDir('luna'), 'luna-ops.json'))?.settled ?? [], (s) => s.end?.termination === 'REFUSED') };
}
const diag = lines(join(stageDir('luna-diag'), 'luna-diag-diag.jsonl')).filter((r) => !r.skipped);
if (diag.length) {
  const v = (x) => diag.filter((r) => r.variant === x);
  const sec = (rows) => ({ n: rows.length, status: Object.fromEntries([...new Set(rows.map((r) => `${r.status}${r.incomplete ? `:${r.incomplete}` : ''}${r.error ? `:${r.error}` : ''}`))].map((k) => [k, count(rows, (r) => `${r.status}${r.incomplete ? `:${r.incomplete}` : ''}${r.error ? `:${r.error}` : ''}` === k)])),
    headersMs: dist(rows.map((r) => r.headersMs)), firstDeltaMs: dist(rows.map((r) => r.firstDeltaMs)), lastDeltaMs: dist(rows.map((r) => r.lastDeltaMs)), totalMs: dist(rows.map((r) => r.totalMs)),
    outputTokens: dist(rows.map((r) => r.outputTokens)), chars: dist(rows.map((r) => r.chars)),
    firstDeltaOver2000: count(rows, (r) => r.firstDeltaMs > 2000), lastDeltaOver5000: count(rows, (r) => r.lastDeltaMs > 5000), totalOver5000: count(rows, (r) => r.totalMs > 5000),
    outputOver160: count(rows, (r) => r.outputTokens > 160) });
  const T = v('T'); const C = v('C');
  const paired = C.map((c) => ({ c, t: T.find((t) => t.source === c.source) })).filter((p) => p.t);
  const capAttempts = (rows) => rows.map((r) => attempts[r.n - 1]).filter((a) => a?.usage);
  out.diagnostics = { T: sec(T), L: sec(v('L')), C: sec(C), K: sec(v('K')),
    capabilityBlock: { pairs: paired.length, firstDeltaDeltaMs: dist(paired.map((p) => p.t.firstDeltaMs - p.c.firstDeltaMs)),
      inputTokensWith: dist(capAttempts(T).map((a) => a.usage.input)), inputTokensWithout: dist(capAttempts(C).map((a) => a.usage.input)) },
    luna: lunaSection(byStage('luna-diag', 'luna')) };
}
const combinedRows = lines(join(stageDir('combined'), 'combined-turns.jsonl'));
if (combinedRows.length) {
  const ops = json(join(stageDir('combined'), 'combined-ops.json'))?.ops ?? [];
  out.phaseB = { luna: lunaSection(byStage('combined', 'luna')), tts: ttsSection(byStage('combined', 'tts')),
    turns: turnsSection(combinedRows, ops),
    concurrentPair: turnsSection(combinedRows.filter((r) => r.conv === 'C03' || r.conv === 'C04'), ops.filter((o) => /^C0[34]#/u.test(o.key))),
    speechOps: Object.fromEntries([...new Set(ops.filter((o) => o.operation === 'synthesis' || /speech/iu.test(o.domain)).map((o) => `${o.domain}|${o.operation}|${o.outcome}|${o.failureClass ?? ''}`))]
      .map((k) => [k, count(ops, (o) => `${o.domain}|${o.operation}|${o.outcome}|${o.failureClass ?? ''}` === k)])) };
}
const lineAttempts = byStage('lines', 'tts');
if (lineAttempts.length) out.lines = { tts: ttsSection(lineAttempts), manifest: json(join(stageDir('lines'), 'candidates', 'manifest.json'))?.takes?.map((t) => ({ file: t.file ?? null, ms: t.ms ?? null, error: t.error ?? null })) };
writeFileSync(join(root, `${mode}-analysis.json`), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
